import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { compileCssFile } from "../lib/stylesheets.js";
import { stylesheetNames, styleTargets } from "../lib/stylesheets.js";
import type {
	ResolvedThemePayload,
	ThemeSourceInfo,
	ThemeTarget,
	UserJsPrefValue,
} from "../types.js";
import { readPackageJsonName, resolveFfcssDirectory } from "./ffcss.js";
import { parseUserJsPreferences, type ResolveThemeOptions } from "./inputs.js";

function copyFilteredDirectory(
	srcDir: string,
	destDir: string,
	ignoredNames: Set<string>,
): void {
	mkdirSync(destDir, { recursive: true });
	for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
		if (ignoredNames.has(entry.name)) continue;
		const srcPath = path.join(srcDir, entry.name);
		const destPath = path.join(destDir, entry.name);
		if (entry.isDirectory()) {
			copyFilteredDirectory(srcPath, destPath, ignoredNames);
		} else {
			cpSync(srcPath, destPath);
		}
	}
}

function collectRootUserJsPrefs(dir: string): Record<string, UserJsPrefValue> {
	const merged: Record<string, UserJsPrefValue> = {};
	for (const candidate of ["user.js", path.join("chrome", "user.js")]) {
		const fullPath = path.join(dir, candidate);
		if (existsSync(fullPath)) {
			Object.assign(
				merged,
				parseUserJsPreferences(readFileSync(fullPath, "utf8")),
			);
		}
	}
	return merged;
}

async function compileOrCopyEntry(
	srcFile: string,
	destFile: string,
): Promise<void> {
	try {
		const compiled = await compileCssFile(srcFile);
		writeFileSync(destFile, compiled.css, "utf8");
	} catch {
		cpSync(srcFile, destFile);
	}
}

/**
 * Resolves a theme directory (local or extracted GitHub repo) into a staged
 * payload.
 */
export async function resolveDirectoryToPayload(
	sourceDir: string,
	options: ResolveThemeOptions,
	baseSource: Omit<ThemeSourceInfo, "protocol">,
): Promise<ResolvedThemePayload> {
	const stagingDir = mkdtempSync(path.join(os.tmpdir(), "fct-stage-"));

	try {
		for (const yamlName of ["ffcss.yaml", "ffcss.yml"]) {
			const yamlPath = path.join(sourceDir, yamlName);
			if (existsSync(yamlPath)) {
				return await resolveFfcssDirectory(
					sourceDir,
					yamlPath,
					stagingDir,
					options,
					baseSource,
				);
			}
		}

		const pkgName = readPackageJsonName(sourceDir);
		const ignored = new Set([
			".git",
			"node_modules",
			"package-lock.json",
			"bun.lock",
			"fxcss-install.json",
		]);

		for (const [cssDir, protocol] of [
			[sourceDir, pkgName ? "firefox-css-theme" : "raw"],
			[path.join(sourceDir, "chrome"), "fxcss"],
		] as const) {
			const targets = styleTargets.filter((target) =>
				existsSync(path.join(cssDir, stylesheetNames[target])),
			);
			if (targets.length === 0) continue;

			copyFilteredDirectory(cssDir, stagingDir, ignored);
			if (cssDir === sourceDir) {
				for (const target of targets) {
					const filename = stylesheetNames[target];
					await compileOrCopyEntry(
						path.join(cssDir, filename),
						path.join(stagingDir, filename),
					);
				}
			}

			const userJsPrefs = collectRootUserJsPrefs(sourceDir);
			return {
				name: baseSource.type === "remote" ? baseSource.repo : pkgName,
				source: { ...baseSource, protocol, packageName: pkgName },
				stagingDir,
				chromeEntry: targets.includes("chrome")
					? stylesheetNames.chrome
					: undefined,
				contentEntry: targets.includes("content")
					? stylesheetNames.content
					: undefined,
				userJsPrefs:
					Object.keys(userJsPrefs).length > 0
						? userJsPrefs
						: undefined,
				warnings: [],
				cleanup: () =>
					rmSync(stagingDir, { recursive: true, force: true }),
			};
		}

		throw new Error(
			"No userChrome.css, userContent.css, or ffcss.yaml found in the theme directory.",
		);
	} catch (error) {
		rmSync(stagingDir, { recursive: true, force: true });
		throw error;
	}
}

/** Writes one stylesheet, or both when the target is `both`. */
export function stageCssEntries(
	stagingDir: string,
	css: string,
	target: ThemeTarget = "both",
): Pick<ResolvedThemePayload, "chromeEntry" | "contentEntry"> {
	const targets = target === "both" ? styleTargets : [target];
	for (const item of targets) {
		writeFileSync(
			path.join(stagingDir, stylesheetNames[item]),
			css,
			"utf8",
		);
	}
	return {
		chromeEntry: targets.includes("chrome")
			? stylesheetNames.chrome
			: undefined,
		contentEntry: targets.includes("content")
			? stylesheetNames.content
			: undefined,
	};
}

/** Stages a raw CSS string or single CSS file for installation. */
export function resolveInlineCssPayload(
	css: string,
	target: ThemeTarget = "both",
	localPath?: string,
): ResolvedThemePayload {
	const stagingDir = mkdtempSync(path.join(os.tmpdir(), "fct-inline-"));
	return {
		source: {
			type: localPath ? "local" : "inline",
			protocol: "raw",
			localPath: localPath,
		},
		stagingDir: stagingDir,
		...stageCssEntries(stagingDir, css, target),
		warnings: [],
		cleanup: () => rmSync(stagingDir, { recursive: true, force: true }),
	};
}

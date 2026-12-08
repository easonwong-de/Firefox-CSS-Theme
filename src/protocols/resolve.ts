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

import { compileCssFile } from "../lib/processor.js";
import type {
	ResolvedThemePayload,
	StyleTarget,
	ThemeProtocol,
	ThemeSourceInfo,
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

		const rootChrome = path.join(sourceDir, "userChrome.css");
		const rootContent = path.join(sourceDir, "userContent.css");
		const pkgName = readPackageJsonName(sourceDir);
		const ignored = new Set([
			".git",
			"node_modules",
			"package-lock.json",
			"bun.lock",
			"fxcss-install.json",
		]);

		if (existsSync(rootChrome) || existsSync(rootContent)) {
			copyFilteredDirectory(sourceDir, stagingDir, ignored);
			const protocol: ThemeProtocol = pkgName
				? "firefox-css-theme"
				: "raw";

			if (existsSync(rootChrome)) {
				await compileOrCopyEntry(
					rootChrome,
					path.join(stagingDir, "userChrome.css"),
				);
			}
			if (existsSync(rootContent)) {
				await compileOrCopyEntry(
					rootContent,
					path.join(stagingDir, "userContent.css"),
				);
			}

			const userJsPrefs = collectRootUserJsPrefs(sourceDir);
			return {
				name: baseSource.type === "remote" ? baseSource.repo : pkgName,
				source: {
					...baseSource,
					protocol: protocol,
					packageName: pkgName,
				},
				stagingDir: stagingDir,
				chromeEntry: existsSync(rootChrome)
					? "userChrome.css"
					: undefined,
				contentEntry: existsSync(rootContent)
					? "userContent.css"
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

		const chromeSubDir = path.join(sourceDir, "chrome");
		const subChrome = path.join(chromeSubDir, "userChrome.css");
		const subContent = path.join(chromeSubDir, "userContent.css");

		if (existsSync(subChrome) || existsSync(subContent)) {
			copyFilteredDirectory(chromeSubDir, stagingDir, ignored);
			const userJsPrefs = collectRootUserJsPrefs(sourceDir);
			return {
				name: baseSource.type === "remote" ? baseSource.repo : pkgName,
				source: {
					...baseSource,
					protocol: "fxcss",
					packageName: pkgName,
				},
				stagingDir: stagingDir,
				chromeEntry: existsSync(subChrome)
					? "userChrome.css"
					: undefined,
				contentEntry: existsSync(subContent)
					? "userContent.css"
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
			`No userChrome.css, userContent.css, ffcss.yaml, or chrome/ directory found in "${sourceDir}".`,
		);
	} catch (error) {
		rmSync(stagingDir, { recursive: true, force: true });
		throw error;
	}
}

/** Stages a raw CSS string or single CSS file for installation. */
export function resolveInlineCssPayload(
	css: string,
	target: StyleTarget = "chrome",
	localPath?: string,
): ResolvedThemePayload {
	const stagingDir = mkdtempSync(path.join(os.tmpdir(), "fct-inline-"));
	const entryFile =
		target === "content" ? "userContent.css" : "userChrome.css";
	writeFileSync(path.join(stagingDir, entryFile), css, "utf8");

	return {
		source: {
			type: localPath ? "local" : "inline",
			protocol: "raw",
			localPath: localPath,
		},
		stagingDir: stagingDir,
		chromeEntry: target === "chrome" ? entryFile : undefined,
		contentEntry: target === "content" ? entryFile : undefined,
		warnings: [],
		cleanup: () => rmSync(stagingDir, { recursive: true, force: true }),
	};
}

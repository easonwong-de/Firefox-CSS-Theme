/**
 * Stages Firefox theme directories and raw CSS for installation.
 *
 * @module
 */

import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import YAML from "yaml";

import type {
	ResolvedThemePayload,
	ThemeSourceInfo,
	ThemeTarget,
	UserJsPrefValue,
} from "../types.js";
import type { ResolveThemeOptions } from "./sources.js";
import {
	compileCssFile,
	stylesheetNames,
	styleTargets,
} from "./stylesheets.js";

/** Parses user_pref("key", value) calls from a Firefox user.js file. */
export function parseUserJsPreferences(
	content: string,
): Record<string, UserJsPrefValue> {
	const prefs: Record<string, UserJsPrefValue> = {};
	const regex =
		/user_pref\s*\(\s*["']([^"']+)["']\s*,\s*(true|false|-?\d+(?:\.\d+)?|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*\)\s*;?/g;

	let match: RegExpExecArray | null;
	while ((match = regex.exec(content)) !== null) {
		const key = match[1];
		const rawVal = match[2];
		if (!key || !rawVal) continue;
		if (rawVal === "true") {
			prefs[key] = true;
		} else if (rawVal === "false") {
			prefs[key] = false;
		} else if (/^-?\d+(?:\.\d+)?$/.test(rawVal)) {
			prefs[key] = Number(rawVal);
		} else {
			try {
				const normalised = rawVal.startsWith("'")
					? `"${rawVal.slice(1, -1).replace(/"/g, '\\"')}"`
					: rawVal;
				prefs[key] = JSON.parse(normalised) as string;
			} catch {
				prefs[key] = rawVal.slice(1, -1);
			}
		}
	}
	return prefs;
}

interface FfcssManifestShape {
	name?: string;
	userChrome?: string | string[];
	userContent?: string | string[];
	assets?: string | string[];
	config?: Record<string, UserJsPrefValue>;
	"user.js"?: string | string[];
	addons?: Array<string | { name?: string; url?: string }>;
	variants?: Record<string, Partial<FfcssManifestShape>>;
}

/** Returns the OS token used by ffcss manifests. */
function getFfcssOsName(): "macos" | "windows" | "linux" {
	if (process.platform === "darwin") return "macos";
	if (process.platform === "win32") return "windows";
	return "linux";
}

/** Normalises a manifest field that accepts one pattern or a list of patterns. */
function toArray(value?: string | string[]): string[] {
	if (!value) return [];
	return Array.isArray(value) ? value : [value];
}

/** Expands OS and variant tokens before resolving an ffcss path pattern. */
function substituteTokens(pattern: string, variantName?: string): string {
	return pattern
		.replace(/\{\{\s*os\s*\}\}/g, getFfcssOsName())
		.replace(/\{\{\s*variant\s*\}\}/g, variantName || "");
}

/**
 * Matches whole relative paths, allowing globstars to cross directory
 * boundaries.
 */
function globToRegExp(globPattern: string): RegExp {
	const normalised = globPattern.split(path.sep).join("/");
	let regexStr = "^";
	let index = 0;

	while (index < normalised.length) {
		const ch = normalised[index] ?? "";
		if (ch === "*") {
			if (normalised[index + 1] === "*") {
				if (normalised[index + 2] === "/") {
					regexStr += "(?:.+/)?";
					index += 3;
				} else {
					regexStr += ".*";
					index += 2;
				}
			} else {
				regexStr += "[^/]*";
				index += 1;
			}
		} else if (ch === "?") {
			regexStr += "[^/]";
			index += 1;
		} else {
			regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			index += 1;
		}
	}
	return new RegExp(`${regexStr}$`);
}

/**
 * Lists relative paths with forward slashes, excluding Git and dependency
 * directories.
 */
function listFilesRecursive(baseDir: string): string[] {
	const results: string[] = [];
	/** Collects subtree paths relative to the original base directory. */
	const walk = (dir: string): void => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			if (entry.name === ".git" || entry.name === "node_modules")
				continue;
			const fullPath = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				walk(fullPath);
			} else {
				results.push(
					path.relative(baseDir, fullPath).split(path.sep).join("/"),
				);
			}
		}
	};
	walk(baseDir);
	return results;
}

/** Resolves literal files and directories before trying the pattern as a glob. */
function matchGlobFiles(baseDir: string, pattern: string): string[] {
	const cleanPattern = pattern.replace(/^\.\//, "");
	const directPath = path.join(baseDir, cleanPattern);
	if (existsSync(directPath)) {
		if (statSync(directPath).isDirectory()) {
			return listFilesRecursive(directPath).map((rel) =>
				path.posix.join(cleanPattern.split(path.sep).join("/"), rel),
			);
		}
		return [cleanPattern.split(path.sep).join("/")];
	}
	const regex = globToRegExp(cleanPattern);
	return listFilesRecursive(baseDir).filter((file) => regex.test(file));
}

/** Stages matched files while preserving their relative paths. */
function copyMatchingRelFiles(
	sourceDir: string,
	stagingDir: string,
	relFiles: string[],
): void {
	for (const rel of relFiles) {
		const src = path.join(sourceDir, rel);
		const dest = path.join(stagingDir, rel);
		if (!existsSync(src) || statSync(src).isDirectory()) continue;
		mkdirSync(path.dirname(dest), { recursive: true });
		cpSync(src, dest);
	}
}

/**
 * Stages the matching files and writes an ordered import stylesheet when
 * needed.
 */
function buildEntryFromPatterns(
	sourceDir: string,
	stagingDir: string,
	patterns: string[],
	entryFileName: string,
): string | undefined {
	const matchedFiles: string[] = [];
	for (const pattern of patterns) {
		for (const file of matchGlobFiles(sourceDir, pattern)) {
			if (!matchedFiles.includes(file)) matchedFiles.push(file);
		}
	}
	if (matchedFiles.length === 0) return undefined;

	copyMatchingRelFiles(sourceDir, stagingDir, matchedFiles);
	if (matchedFiles.length === 1 && matchedFiles[0] === entryFileName) {
		return entryFileName;
	}

	const imports = matchedFiles.map((rel) => `@import url("./${rel}");`);
	writeFileSync(
		path.join(stagingDir, entryFileName),
		`${imports.join("\n")}\n`,
		"utf8",
	);
	return entryFileName;
}

/** Reads an optional package.json name field from a theme directory. */
export function readPackageJsonName(dir: string): string | undefined {
	const pkgPath = path.join(dir, "package.json");
	if (!existsSync(pkgPath)) return undefined;
	try {
		const parsed = JSON.parse(readFileSync(pkgPath, "utf8")) as {
			name?: unknown;
		};
		return typeof parsed.name === "string" && parsed.name.trim().length > 0
			? parsed.name.trim()
			: undefined;
	} catch {
		return undefined;
	}
}

/** Resolves an ffcss.yaml or ffcss.yml theme directory into a staged payload. */
export async function resolveFfcssDirectory(
	sourceDir: string,
	manifestPath: string,
	stagingDir: string,
	options: ResolveThemeOptions,
	baseSource: Omit<ThemeSourceInfo, "protocol">,
): Promise<ResolvedThemePayload> {
	const rawManifest = (YAML.parse(readFileSync(manifestPath, "utf8")) ||
		{}) as FfcssManifestShape;

	const variantKeys = rawManifest.variants
		? Object.keys(rawManifest.variants)
		: [];
	let selectedVariant = options.variant;
	if (variantKeys.length > 0 && !selectedVariant) {
		selectedVariant =
			options.chooseVariant && variantKeys.length > 1
				? await options.chooseVariant(variantKeys)
				: variantKeys[0];
	}

	if (
		selectedVariant !== undefined &&
		!variantKeys.includes(selectedVariant)
	) {
		throw new Error(
			`Unknown theme variant "${selectedVariant}". Available variants: ${variantKeys.join(", ") || "none"}.`,
		);
	}

	const variantOverride =
		(selectedVariant && rawManifest.variants?.[selectedVariant]) || {};
	const mergedManifest: FfcssManifestShape = {
		...rawManifest,
		...variantOverride,
		config: {
			...(rawManifest.config || {}),
			...(variantOverride.config || {}),
		},
	};

	for (const pattern of toArray(mergedManifest.assets).map((p) =>
		substituteTokens(p, selectedVariant),
	)) {
		copyMatchingRelFiles(
			sourceDir,
			stagingDir,
			matchGlobFiles(sourceDir, pattern),
		);
	}

	const chromeEntry = buildEntryFromPatterns(
		sourceDir,
		stagingDir,
		toArray(
			mergedManifest.userChrome ??
				(existsSync(path.join(sourceDir, "userChrome.css"))
					? "userChrome.css"
					: undefined),
		).map((p) => substituteTokens(p, selectedVariant)),
		"userChrome.css",
	);
	const contentEntry = buildEntryFromPatterns(
		sourceDir,
		stagingDir,
		toArray(
			mergedManifest.userContent ??
				(existsSync(path.join(sourceDir, "userContent.css"))
					? "userContent.css"
					: undefined),
		).map((p) => substituteTokens(p, selectedVariant)),
		"userContent.css",
	);

	const userJsPrefs: Record<string, UserJsPrefValue> = {
		...(mergedManifest.config || {}),
	};
	for (const pattern of toArray(mergedManifest["user.js"]).map((p) =>
		substituteTokens(p, selectedVariant),
	)) {
		for (const file of matchGlobFiles(sourceDir, pattern)) {
			Object.assign(
				userJsPrefs,
				parseUserJsPreferences(
					readFileSync(path.join(sourceDir, file), "utf8"),
				),
			);
		}
	}

	const warnings: string[] = [];
	const addonNames = (mergedManifest.addons || [])
		.map((item) =>
			typeof item === "string"
				? item
				: [item.name, item.url].filter(Boolean).join(" "),
		)
		.filter(Boolean);
	if (addonNames.length > 0) {
		warnings.push(
			`Theme recommends helper add-ons: ${addonNames.join(", ")}`,
		);
	}

	const pkgName = readPackageJsonName(sourceDir);
	return {
		name:
			baseSource.type === "remote"
				? baseSource.repo
				: pkgName || mergedManifest.name,
		source: {
			...baseSource,
			protocol: "ffcss",
			variant: selectedVariant,
			packageName: pkgName,
		},
		stagingDir: stagingDir,
		chromeEntry: chromeEntry,
		contentEntry: contentEntry,
		userJsPrefs:
			Object.keys(userJsPrefs).length > 0 ? userJsPrefs : undefined,
		warnings: warnings,
		cleanup: () => rmSync(stagingDir, { recursive: true, force: true }),
	};
}

/** Copies a tree and excludes the named entries at every directory level. */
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

/** Merges root and chrome preferences, with chrome taking precedence. */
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

/**
 * Inlines imports where possible and preserves the stylesheet if compilation
 * fails.
 */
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

/** Writes userChrome.css, userContent.css, or both. */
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

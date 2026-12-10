import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";

import YAML from "yaml";

import type {
	ResolvedThemePayload,
	ThemeSourceInfo,
	UserJsPrefValue,
} from "../types.js";
import { parseUserJsPreferences, type ResolveThemeOptions } from "./inputs.js";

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

function getFfcssOsName(): "macos" | "windows" | "linux" {
	if (process.platform === "darwin") return "macos";
	if (process.platform === "win32") return "windows";
	return "linux";
}

function toArray(value?: string | string[]): string[] {
	if (!value) return [];
	return Array.isArray(value) ? value : [value];
}

function substituteTokens(pattern: string, variantName?: string): string {
	return pattern
		.replace(/\{\{\s*os\s*\}\}/g, getFfcssOsName())
		.replace(/\{\{\s*variant\s*\}\}/g, variantName || "");
}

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

function listFilesRecursive(baseDir: string): string[] {
	const results: string[] = [];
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

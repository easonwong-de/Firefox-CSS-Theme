/**
 * Validates and stores each profile's theme manifest and resolves its numbered
 * themes.
 *
 * @module
 */

import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";

import { z } from "zod";

import type {
	ChromeDirState,
	InstalledThemeEntry,
	StyleTarget,
	TargetBinding,
	ThemeMetaManifest,
} from "../types.js";
import { styleTargets } from "./stylesheets.js";

export const META_FILENAME = "firefox-css-theme.json";
export const MANAGED_DIR_NAME = ".firefox-css-theme";
export const THEMES_SUBDIR = "themes";
export const BACKUP_SUBDIR = "backup";
export const FXCSS_META_FILENAME = "fxcss-install.json";

const targetBindingSchema = z.object({
	enabled: z.boolean(),
	entryFile: z.string(),
	order: z.number().int().nonnegative(),
});

const themeSourceSchema = z.object({
	type: z.enum(["remote", "local", "inline", "adopted"]),
	protocol: z.enum(["ffcss", "fxcss", "firefox-css-theme", "raw"]),
	repo: z.string().optional(),
	repoUrl: z.string().optional(),
	ref: z.string().optional(),
	commit: z.string().optional(),
	remoteUpdatedAt: z.string().optional(),
	targetSelection: z.enum(["fixed", "shared"]).optional(),
	variant: z.string().optional(),
	localPath: z.string().optional(),
	packageName: z.string().optional(),
});

const installedThemeSchema = z.object({
	id: z.string(),
	name: z.string(),
	source: themeSourceSchema,
	installedAt: z.string(),
	updatedAt: z.string(),
	userJsPrefs: z
		.record(z.string(), z.union([z.boolean(), z.number(), z.string()]))
		.optional(),
	targets: z.object({
		chrome: targetBindingSchema.optional(),
		content: targetBindingSchema.optional(),
	}),
});

const metaManifestSchema = z.object({
	version: z.literal(1),
	customCounter: z.number().int().nonnegative(),
	themes: z.array(installedThemeSchema),
});

export interface NumberedTargetItem {
	index: number;
	target: StyleTarget;
	entry: InstalledThemeEntry;
	binding: TargetBinding;
}

/** Returns the chrome directory path inside a Firefox profile directory. */
export function getChromeDir(profileDir: string): string {
	return path.join(profileDir, "chrome");
}

/** Returns the metadata file path inside a profile's chrome directory. */
export function getMetaPath(profileDir: string): string {
	return path.join(getChromeDir(profileDir), META_FILENAME);
}

/** Returns the managed themes storage directory inside chrome. */
export function getThemesStorageDir(profileDir: string): string {
	return path.join(getChromeDir(profileDir), MANAGED_DIR_NAME, THEMES_SUBDIR);
}

/** Returns the folder that holds files moved out of the live setup. */
export function getBackupDir(profileDir: string): string {
	return path.join(getChromeDir(profileDir), MANAGED_DIR_NAME, BACKUP_SUBDIR);
}

/** Creates an empty theme metadata manifest. */
export function createEmptyManifest(): ThemeMetaManifest {
	return { version: 1, customCounter: 0, themes: [] };
}

/** Inspects a profile's chrome folder to determine its management state. */
export function inspectChromeDir(profileDir: string): {
	state: ChromeDirState;
	hasFxcssMeta: boolean;
} {
	const chromeDir = getChromeDir(profileDir);
	const hasFxcssMeta = existsSync(path.join(chromeDir, FXCSS_META_FILENAME));
	if (existsSync(getMetaPath(profileDir))) {
		return { state: "managed", hasFxcssMeta: hasFxcssMeta };
	}
	const entries = existsSync(chromeDir)
		? readdirSync(chromeDir).filter((entry) => entry !== ".DS_Store")
		: [];
	return {
		state: entries.length === 0 ? "empty" : "unmanaged",
		hasFxcssMeta: hasFxcssMeta,
	};
}

/** Reads and validates the chrome/firefox-css-theme.json manifest. */
export function readMetaManifest(profileDir: string): ThemeMetaManifest {
	const metaPath = getMetaPath(profileDir);
	if (!existsSync(metaPath)) return createEmptyManifest();
	const rawJson = JSON.parse(readFileSync(metaPath, "utf8")) as unknown;
	return metaManifestSchema.parse(rawJson);
}

/** Writes the chrome/firefox-css-theme.json manifest to disk. */
export function writeMetaManifest(
	profileDir: string,
	manifest: ThemeMetaManifest,
): void {
	mkdirSync(getChromeDir(profileDir), { recursive: true });
	writeFileSync(
		getMetaPath(profileDir),
		`${JSON.stringify(manifest, null, 2)}\n`,
		"utf8",
	);
}

/** Returns themes bound to a specific target sorted by cascade order. */
export function getThemesForTarget(
	manifest: ThemeMetaManifest,
	target: StyleTarget,
): Array<{ entry: InstalledThemeEntry; binding: TargetBinding }> {
	return manifest.themes
		.flatMap((entry) => {
			const binding = entry.targets[target];
			return binding ? [{ entry: entry, binding: binding }] : [];
		})
		.sort((a, b) => a.binding.order - b.binding.order);
}

/**
 * Returns all themes numbered consecutively across userChrome followed by
 * userContent so every item has a unique number.
 */
export function getNumberedTargetItems(
	manifest: ThemeMetaManifest,
	targetFilter?: StyleTarget,
): NumberedTargetItem[] {
	const all = styleTargets
		.flatMap((target) =>
			getThemesForTarget(manifest, target).map((item) => ({
				target,
				...item,
			})),
		)
		.map((item, index) => ({ index: index + 1, ...item }));
	return targetFilter
		? all.filter((item) => item.target === targetFilter)
		: all;
}

/** Resolves a 1-based theme number from `list --profile <number>`. */
export function resolveTargetSelection(
	manifest: ThemeMetaManifest,
	selector: string,
	explicitTarget?: StyleTarget,
): NumberedTargetItem {
	const trimmed = selector.trim();
	if (!/^[1-9]\d*$/.test(trimmed)) {
		throw new Error("Use a theme number from `list --profile <number>`.");
	}
	const match = getNumberedTargetItems(manifest, explicitTarget).find(
		(item) => item.index === Number(trimmed),
	);
	if (!match) {
		throw new Error(
			`Theme ${trimmed} not found. Get theme numbers with \`list --profile <number>\`.`,
		);
	}
	return match;
}

/** Resolves a 1-based theme number from `list` to its installed theme. */
export function resolveThemeBySelector(
	manifest: ThemeMetaManifest,
	selector: string,
	target?: StyleTarget,
): InstalledThemeEntry {
	return resolveTargetSelection(manifest, selector, target).entry;
}

/** Counts themes enabled for userChrome or userContent. */
export function countActiveThemes(profileDir: string): number {
	return readMetaManifest(profileDir).themes.filter((theme) =>
		styleTargets.some((target) => theme.targets[target]?.enabled),
	).length;
}

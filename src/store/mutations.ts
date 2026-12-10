import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

import { styleTargets } from "../lib/stylesheets.js";
import type {
	InstalledThemeEntry,
	ResolvedThemePayload,
	StyleTarget,
	ThemeMetaManifest,
} from "../types.js";
import {
	backupThemeDir,
	ensureEmptyManifest,
	eraseChromeDir,
	regenerateRootStylesheets,
	saveThemeSetup,
} from "./filesystem.js";
import {
	getThemesForTarget,
	getThemesStorageDir,
	inspectChromeDir,
	readMetaManifest,
	writeMetaManifest,
} from "./manifest.js";

function normaliseTargetOrders(
	manifest: ThemeMetaManifest,
	target: StyleTarget,
): void {
	getThemesForTarget(manifest, target).forEach(({ binding }, index) => {
		binding.order = index;
	});
}

function makeUniqueId(baseName: string, existingIds: Set<string>): string {
	const baseSlug =
		baseName
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "theme";
	if (!existingIds.has(baseSlug)) return baseSlug;
	let suffix = 2;
	while (existingIds.has(`${baseSlug}-${suffix}`)) suffix += 1;
	return `${baseSlug}-${suffix}`;
}

/**
 * Installs (replaces) or adds (appends) a resolved theme payload into the
 * target Firefox profile's chrome store.
 */
export function applyThemePayload(
	profileDir: string,
	payload: ResolvedThemePayload,
	mode: "install" | "add",
): { manifest: ThemeMetaManifest; entry: InstalledThemeEntry } {
	if (!payload.chromeEntry && !payload.contentEntry) {
		throw new Error("No userChrome.css or userContent.css found to apply.");
	}

	let manifest: ThemeMetaManifest;
	if (mode === "install") {
		manifest = eraseChromeDir(profileDir);
	} else {
		const { state } = inspectChromeDir(profileDir);
		if (state === "unmanaged") {
			throw new Error(
				"Manage existing files in chrome/ before appending.",
			);
		}
		manifest =
			state === "managed"
				? readMetaManifest(profileDir)
				: ensureEmptyManifest(profileDir);
	}

	const displayName = payload.name?.trim()
		? payload.name.trim()
		: `custom theme ${manifest.customCounter++}`;
	const themeId = makeUniqueId(
		displayName,
		new Set(manifest.themes.map((item) => item.id)),
	);
	const destDir = path.join(getThemesStorageDir(profileDir), themeId);

	mkdirSync(destDir, { recursive: true });
	cpSync(payload.stagingDir, destDir, { recursive: true });

	const now = new Date().toISOString();
	const newEntry: InstalledThemeEntry = {
		id: themeId,
		name: displayName,
		source: payload.source,
		installedAt: now,
		updatedAt: now,
		userJsPrefs: payload.userJsPrefs,
		targets: {
			chrome: payload.chromeEntry
				? {
						enabled: true,
						entryFile: payload.chromeEntry,
						order: getThemesForTarget(manifest, "chrome").length,
					}
				: undefined,
			content: payload.contentEntry
				? {
						enabled: true,
						entryFile: payload.contentEntry,
						order: getThemesForTarget(manifest, "content").length,
					}
				: undefined,
		},
	};

	manifest.themes.push(newEntry);
	saveThemeSetup(profileDir, manifest);
	return { manifest: manifest, entry: newEntry };
}

/** Enables or disables a theme for a specific stylesheet target. */
export function setTargetEnabled(
	profileDir: string,
	themeId: string,
	target: StyleTarget,
	enabled: boolean,
): ThemeMetaManifest {
	return setThemeEnabled(profileDir, themeId, enabled, target);
}

/** Enables or disables one binding or every binding of an installed theme. */
export function setThemeEnabled(
	profileDir: string,
	themeId: string,
	enabled: boolean,
	target?: StyleTarget,
): ThemeMetaManifest {
	const manifest = readMetaManifest(profileDir);
	const entry = manifest.themes.find((item) => item.id === themeId);
	if (!entry) throw new Error(`Theme "${themeId}" not found.`);
	const targets = target
		? [target]
		: styleTargets.filter((target) => entry.targets[target]);
	if (targets.length === 0)
		throw new Error(`Theme "${themeId}" has no stylesheet bindings.`);

	for (const target of targets) {
		const binding = entry.targets[target];
		if (!binding)
			throw new Error(
				`Theme "${themeId}" does not have a ${target} target.`,
			);
		binding.enabled = enabled;
	}
	saveThemeSetup(profileDir, manifest);
	return manifest;
}

/** Moves a theme one position up or down within a target tab's order. */
export function moveTargetOrder(
	profileDir: string,
	themeId: string,
	target: StyleTarget,
	direction: "up" | "down",
): ThemeMetaManifest {
	const manifest = readMetaManifest(profileDir);
	const sorted = getThemesForTarget(manifest, target);
	const index = sorted.findIndex((item) => item.entry.id === themeId);
	if (index === -1) {
		throw new Error(`Theme "${themeId}" does not exist in ${target}.`);
	}

	const swapIndex = direction === "up" ? index - 1 : index + 1;
	const current = sorted[index];
	const swapItem = sorted[swapIndex];
	if (!current || !swapItem) return manifest;

	const currentOrder = current.binding.order;
	current.binding.order = swapItem.binding.order;
	swapItem.binding.order = currentOrder;
	normaliseTargetOrders(manifest, target);

	writeMetaManifest(profileDir, manifest);
	regenerateRootStylesheets(profileDir, manifest);
	return manifest;
}

/** Removes a theme from a specific target, or from the profile completely. */
export function removeThemeTarget(
	profileDir: string,
	themeId: string,
	target?: StyleTarget,
): { manifest: ThemeMetaManifest; fullyDeleted: boolean; backupPath?: string } {
	const manifest = readMetaManifest(profileDir);
	const themeIndex = manifest.themes.findIndex((item) => item.id === themeId);
	const theme = manifest.themes[themeIndex];
	if (themeIndex === -1 || !theme)
		throw new Error(`Theme "${themeId}" not found.`);
	if (target) {
		if (!theme.targets[target]) {
			throw new Error(
				`Theme "${themeId}" is not installed in ${target}.`,
			);
		}
		delete theme.targets[target];
		theme.source.targetSelection ??= "fixed";
		normaliseTargetOrders(manifest, target);
	} else {
		delete theme.targets.chrome;
		delete theme.targets.content;
		normaliseTargetOrders(manifest, "chrome");
		normaliseTargetOrders(manifest, "content");
	}

	let fullyDeleted = false;
	let backupPath: string | undefined;
	if (!theme.targets.chrome && !theme.targets.content) {
		manifest.themes.splice(themeIndex, 1);
		backupPath = backupThemeDir(profileDir, themeId);
		fullyDeleted = true;
	}

	saveThemeSetup(profileDir, manifest);
	return { manifest, fullyDeleted, backupPath };
}

/** Replaces an existing managed theme's stored files during an update. */
export function replaceThemePayloadInPlace(
	profileDir: string,
	themeId: string,
	payload: ResolvedThemePayload,
): { manifest: ThemeMetaManifest; entry: InstalledThemeEntry } {
	const manifest = readMetaManifest(profileDir);
	const entry = manifest.themes.find((item) => item.id === themeId);
	if (!entry) throw new Error(`Theme "${themeId}" not found.`);

	const selection = entry.source.targetSelection;
	const sharedEntry =
		selection === "shared"
			? (payload.chromeEntry ?? payload.contentEntry)
			: undefined;
	const chromeEntry =
		!selection || entry.targets.chrome
			? (sharedEntry ?? payload.chromeEntry)
			: undefined;
	const contentEntry =
		!selection || entry.targets.content
			? (sharedEntry ?? payload.contentEntry)
			: undefined;
	if (!chromeEntry && !contentEntry) {
		throw new Error(
			"The updated source no longer provides CSS for the selected targets.",
		);
	}

	const destDir = path.join(getThemesStorageDir(profileDir), themeId);
	if (existsSync(destDir)) rmSync(destDir, { recursive: true, force: true });
	mkdirSync(destDir, { recursive: true });
	cpSync(payload.stagingDir, destDir, { recursive: true });

	entry.source = selection
		? { ...payload.source, targetSelection: selection }
		: payload.source;
	entry.updatedAt = new Date().toISOString();
	entry.userJsPrefs = payload.userJsPrefs;

	const updateTargetBinding = (
		target: StyleTarget,
		newEntryFile?: string,
	): void => {
		const existing = entry.targets[target];
		if (!newEntryFile) {
			delete entry.targets[target];
			normaliseTargetOrders(manifest, target);
		} else if (existing) {
			existing.entryFile = newEntryFile;
		} else {
			entry.targets[target] = {
				enabled: true,
				entryFile: newEntryFile,
				order: getThemesForTarget(manifest, target).length,
			};
		}
	};

	updateTargetBinding("chrome", chromeEntry);
	updateTargetBinding("content", contentEntry);

	saveThemeSetup(profileDir, manifest);
	return { manifest: manifest, entry: entry };
}

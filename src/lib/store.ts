/**
 * Installs, updates and backs up themes in Firefox profiles.
 *
 * @module
 */

import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";

import type {
	InstalledThemeEntry,
	ResolvedThemePayload,
	StyleTarget,
	ThemeMetaManifest,
	ThemeRemoval,
	UnmanagedChromeAction,
	UserJsPrefValue,
} from "../types.js";
import {
	createEmptyManifest,
	FXCSS_META_FILENAME,
	getBackupDir,
	getChromeDir,
	getMetaPath,
	getThemesForTarget,
	getThemesStorageDir,
	inspectChromeDir,
	MANAGED_DIR_NAME,
	META_FILENAME,
	readMetaManifest,
	THEMES_SUBDIR,
	writeMetaManifest,
} from "./manifest.js";
import { stylesheetNames, styleTargets, targetLabels } from "./stylesheets.js";

/**
 * Ensures legacy stylesheet customisation is enabled and merges theme-declared
 * preferences into the profile's user.js file.
 */
export function syncUserJsPreferences(
	profileDir: string,
	manifest: ThemeMetaManifest,
): void {
	const userJsPath = path.join(profileDir, "user.js");
	const mergedPrefs: Record<string, UserJsPrefValue> = {
		"toolkit.legacyUserProfileCustomizations.stylesheets": true,
	};

	for (const theme of manifest.themes) {
		const isAnyEnabled =
			theme.targets.chrome?.enabled || theme.targets.content?.enabled;
		if (!isAnyEnabled || !theme.userJsPrefs) continue;
		Object.assign(mergedPrefs, theme.userJsPrefs);
	}

	let content = existsSync(userJsPath)
		? readFileSync(userJsPath, "utf8")
		: "";

	for (const [key, value] of Object.entries(mergedPrefs)) {
		const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const prefLine = `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`;
		const prefRegex = new RegExp(
			`user_pref\\s*\\(\\s*["']${escapedKey}["']\\s*,[^)]*\\);?`,
		);
		content = prefRegex.test(content)
			? content.replace(prefRegex, prefLine)
			: `${content.trimEnd()}${content.trimEnd() ? "\n" : ""}${prefLine}`;
	}

	writeFileSync(userJsPath, `${content.trimEnd()}\n`, "utf8");
}

/**
 * Regenerates chrome/userChrome.css and chrome/userContent.css from enabled
 * theme entries in cascade order.
 */
export function regenerateRootStylesheets(
	profileDir: string,
	manifest: ThemeMetaManifest,
): void {
	const chromeDir = getChromeDir(profileDir);
	mkdirSync(chromeDir, { recursive: true });

	for (const target of styleTargets) {
		const outPath = path.join(chromeDir, stylesheetNames[target]);
		const enabledThemes = getThemesForTarget(manifest, target).filter(
			({ binding }) => binding.enabled,
		);

		if (enabledThemes.length === 0) {
			if (existsSync(outPath)) rmSync(outPath, { force: true });
			continue;
		}

		const importLines = enabledThemes.map(({ entry, binding }) => {
			const posixEntry = binding.entryFile.split(path.sep).join("/");
			return `@import url("./${MANAGED_DIR_NAME}/${THEMES_SUBDIR}/${entry.id}/${posixEntry}");`;
		});
		writeFileSync(
			outPath,
			[
				"/* Managed by firefox-css-theme — do not edit manually */",
				...importLines,
				"",
			].join("\n"),
			"utf8",
		);
	}
}

/**
 * Persists the theme manifest and refreshes the profile stylesheets and
 * preferences.
 */
export function saveThemeSetup(
	profileDir: string,
	manifest: ThemeMetaManifest,
): void {
	writeMetaManifest(profileDir, manifest);
	regenerateRootStylesheets(profileDir, manifest);
	syncUserJsPreferences(profileDir, manifest);
}

/** Erases existing chrome contents and initialises an empty manifest. */
export function eraseChromeDir(profileDir: string): ThemeMetaManifest {
	const chromeDir = getChromeDir(profileDir);
	if (existsSync(chromeDir))
		rmSync(chromeDir, { recursive: true, force: true });
	return ensureEmptyManifest(profileDir);
}

/**
 * Creates the backup directory and chooses an unused timestamped path within
 * it.
 */
function backupDestination(profileDir: string, name: string): string {
	const root = getBackupDir(profileDir);
	mkdirSync(root, { recursive: true });
	const stamp = new Date().toISOString().replace(/[:.]/g, "-");
	let dest = path.join(root, `${stamp}-${name}`);
	let suffix = 2;
	while (existsSync(dest)) {
		dest = path.join(root, `${stamp}-${name}-${suffix}`);
		suffix += 1;
	}
	return dest;
}

/**
 * Moves unmanaged chrome/ files into the backup folder and initialises an empty
 * manifest.
 */
export function backupUnmanagedChrome(profileDir: string): {
	manifest: ThemeMetaManifest;
	backupPath: string;
} {
	requireUnmanagedChrome(profileDir);
	const chromeDir = getChromeDir(profileDir);
	const backupPath = backupDestination(profileDir, "chrome");
	mkdirSync(backupPath, { recursive: true });
	for (const entryName of listUnmanagedChromeEntries(chromeDir)) {
		renameSync(
			path.join(chromeDir, entryName),
			path.join(backupPath, entryName),
		);
	}
	return { manifest: ensureEmptyManifest(profileDir), backupPath };
}

/** Permanently deletes unmanaged chrome files and initialises an empty manifest. */
export function purgeUnmanagedChrome(profileDir: string): ThemeMetaManifest {
	requireUnmanagedChrome(profileDir);
	const chromeDir = getChromeDir(profileDir);
	for (const entryName of listUnmanagedChromeEntries(chromeDir)) {
		rmSync(path.join(chromeDir, entryName), {
			recursive: true,
			force: true,
		});
	}
	return ensureEmptyManifest(profileDir);
}

/** Applies an action to unmanaged chrome files and reports the result. */
export function handleUnmanagedChrome(
	profileDir: string,
	action: UnmanagedChromeAction = "error",
): { manifest: ThemeMetaManifest; message: string } {
	if (action === "error") {
		throw new Error(
			"Found unmanaged files in chrome/. Rerun with --unmanaged backup, store, or purge.",
		);
	} else if (action === "backup") {
		const { manifest, backupPath } = backupUnmanagedChrome(profileDir);
		return { manifest, message: `Moved existing files to ${backupPath}.` };
	} else if (action === "store") {
		const manifest = adoptUnmanagedChrome(profileDir);
		return {
			manifest,
			message: 'Stored existing files as "custom theme 0".',
		};
	} else if (action === "purge") {
		const manifest = purgeUnmanagedChrome(profileDir);
		return {
			manifest,
			message: "Permanently deleted unmanaged chrome files.",
		};
	}
	throw new Error("Specify error, backup, store, or purge for --unmanaged.");
}

function listUnmanagedChromeEntries(chromeDir: string): string[] {
	const ignored = new Set([".DS_Store", MANAGED_DIR_NAME, META_FILENAME]);
	return readdirSync(chromeDir).filter((entry) => !ignored.has(entry));
}

/** Moves a stored theme directory into the backup folder. */
export function backupThemeDir(
	profileDir: string,
	themeId: string,
): string | undefined {
	const themeDir = path.join(getThemesStorageDir(profileDir), themeId);
	if (!existsSync(themeDir)) return undefined;
	const backupPath = backupDestination(profileDir, themeId);
	renameSync(themeDir, backupPath);
	return backupPath;
}

/** Writes an empty manifest and enables Firefox's legacy stylesheet preference. */
export function ensureEmptyManifest(profileDir: string): ThemeMetaManifest {
	mkdirSync(getChromeDir(profileDir), { recursive: true });
	const manifest = createEmptyManifest();
	writeMetaManifest(profileDir, manifest);
	syncUserJsPreferences(profileDir, manifest);
	return manifest;
}

/** Returns the actual stylesheet filename, preferring an exact case match. */
function findEntryFileInDir(
	dir: string,
	expectedName: string,
): string | undefined {
	if (!existsSync(dir)) return undefined;
	if (existsSync(path.join(dir, expectedName))) return expectedName;
	return readdirSync(dir).find(
		(entry) => entry.toLowerCase() === expectedName.toLowerCase(),
	);
}

/**
 * Adopts pre-existing unmanaged chrome/ files as "custom theme 0" and writes
 * the initial firefox-css-theme.json manifest.
 */
export function adoptUnmanagedChrome(profileDir: string): ThemeMetaManifest {
	requireUnmanagedChrome(profileDir);
	const chromeDir = getChromeDir(profileDir);
	const themeId = "custom-theme-0";
	const destThemeDir = path.join(getThemesStorageDir(profileDir), themeId);
	mkdirSync(destThemeDir, { recursive: true });

	for (const entryName of listUnmanagedChromeEntries(chromeDir)) {
		renameSync(
			path.join(chromeDir, entryName),
			path.join(destThemeDir, entryName),
		);
	}

	let fxcssSource: { repo?: string; ref?: string; commit?: string } = {};
	const fxcssMetaPath = path.join(destThemeDir, FXCSS_META_FILENAME);
	if (existsSync(fxcssMetaPath)) {
		try {
			const parsed = JSON.parse(readFileSync(fxcssMetaPath, "utf8")) as {
				source?: { repository?: string; ref?: string; commit?: string };
			};
			fxcssSource = {
				repo: parsed.source?.repository,
				ref: parsed.source?.ref,
				commit: parsed.source?.commit,
			};
		} catch {
			fxcssSource = {};
		}
	}

	const chromeEntry = findEntryFileInDir(destThemeDir, "userChrome.css");
	const contentEntry = findEntryFileInDir(destThemeDir, "userContent.css");
	const now = new Date().toISOString();

	const newEntry: InstalledThemeEntry = {
		id: themeId,
		name: "custom theme 0",
		source: {
			type: "adopted",
			protocol: fxcssSource.repo ? "fxcss" : "raw",
			repo: fxcssSource.repo,
			ref: fxcssSource.ref,
			commit: fxcssSource.commit,
		},
		installedAt: now,
		updatedAt: now,
		targets: {
			chrome: chromeEntry
				? { enabled: true, entryFile: chromeEntry, order: 0 }
				: undefined,
			content: contentEntry
				? { enabled: true, entryFile: contentEntry, order: 0 }
				: undefined,
		},
	};

	const manifest: ThemeMetaManifest = {
		version: 1,
		customCounter: 1,
		themes: [newEntry],
	};

	saveThemeSetup(profileDir, manifest);
	return manifest;
}

/** Requires unmanaged files in the profile's chrome folder. */
function requireUnmanagedChrome(profileDir: string): void {
	if (inspectChromeDir(profileDir).state !== "unmanaged") {
		throw new Error("No unmanaged files found in chrome/.");
	}
}

/** Renumbers themes in their current cascade order. */
function normaliseTargetOrders(
	manifest: ThemeMetaManifest,
	target: StyleTarget,
): void {
	getThemesForTarget(manifest, target).forEach(({ binding }, index) => {
		binding.order = index;
	});
}

/** Derives a theme ID from its name and adds a numeric suffix on collision. */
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
	removal: ThemeRemoval = "backup",
): {
	manifest: ThemeMetaManifest;
	entry: InstalledThemeEntry;
	backupPath?: string;
} {
	if (!payload.chromeEntry && !payload.contentEntry) {
		throw new Error("No userChrome.css or userContent.css found to apply.");
	}

	const { state } = inspectChromeDir(profileDir);
	if (state === "unmanaged") {
		throw new Error("Manage existing files in chrome/ before installing.");
	}
	const previous =
		state === "managed" ? readMetaManifest(profileDir) : undefined;
	const manifest =
		mode === "add" && previous ? previous : createEmptyManifest();

	const displayName = payload.name?.trim()
		? payload.name.trim()
		: `custom theme ${manifest.customCounter++}`;
	const themeId = makeUniqueId(
		displayName,
		new Set(manifest.themes.map((item) => item.id)),
	);
	const destDir = path.join(getThemesStorageDir(profileDir), themeId);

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
	const install = () => {
		mkdirSync(destDir, { recursive: true });
		cpSync(payload.stagingDir, destDir, { recursive: true });
		saveThemeSetup(profileDir, manifest);
	};
	if (mode === "install" && previous?.themes.length) {
		const backupPath = replaceManagedSetup(
			profileDir,
			previous,
			install,
			removal,
		);
		return { manifest, entry: newEntry, backupPath };
	}
	install();
	return { manifest, entry: newEntry };
}

/**
 * Replaces installed themes and retains their previous manifest and files when
 * requested.
 */
function replaceManagedSetup(
	profileDir: string,
	previous: ThemeMetaManifest,
	install: () => void,
	removal: ThemeRemoval,
): string | undefined {
	const themesDir = getThemesStorageDir(profileDir);
	const snapshot = backupDestination(profileDir, "setup");
	const previousThemesDir = path.join(snapshot, THEMES_SUBDIR);
	mkdirSync(snapshot);
	try {
		cpSync(getMetaPath(profileDir), path.join(snapshot, META_FILENAME));
		if (existsSync(themesDir)) renameSync(themesDir, previousThemesDir);
	} catch (error) {
		rmSync(snapshot, { recursive: true, force: true });
		throw error;
	}

	try {
		install();
	} catch (error) {
		rmSync(themesDir, { recursive: true, force: true });
		if (existsSync(previousThemesDir))
			renameSync(previousThemesDir, themesDir);
		saveThemeSetup(profileDir, previous);
		rmSync(snapshot, { recursive: true, force: true });
		throw error;
	}

	if (removal === "backup") return snapshot;
	rmSync(snapshot, { recursive: true, force: true });
	return undefined;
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

/** Enables or disables a theme for both, userChrome, or userContent. */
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
		throw new Error(
			`Theme "${themeId}" is installed for neither userChrome nor userContent.`,
		);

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

/** Reports whether a theme is custom or local, and so can be renamed. */
export function isRenamable({ source }: InstalledThemeEntry): boolean {
	return source.type !== "remote";
}

/** Changes a custom or local theme's display name. */
export function renameTheme(
	profileDir: string,
	themeId: string,
	name: string,
): ThemeMetaManifest {
	const trimmed = name.trim();
	if (!trimmed) throw new Error("Enter a theme name.");
	const manifest = readMetaManifest(profileDir);
	const entry = manifest.themes.find((item) => item.id === themeId);
	if (!entry) throw new Error(`Theme "${themeId}" not found.`);
	if (!isRenamable(entry))
		throw new Error(
			`"${entry.name}" is a remote theme and cannot be renamed.`,
		);
	entry.name = trimmed;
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

/**
 * Removes a theme from userChrome or userContent and handles its files when
 * fully removed.
 */
export function removeThemeTarget(
	profileDir: string,
	themeId: string,
	target?: StyleTarget,
	removal: ThemeRemoval = "backup",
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

	const fullyDeleted = !theme.targets.chrome && !theme.targets.content;
	if (removal === "delete") {
		if (!fullyDeleted) {
			const remainingTarget = theme.targets.chrome ? "chrome" : "content";
			throw new Error(
				`The theme is still installed for ${targetLabels[remainingTarget]}.`,
			);
		}
		if (
			!themeId ||
			themeId === "." ||
			themeId === ".." ||
			/[\\/]/.test(themeId)
		) {
			throw new Error("Invalid theme ID for file deletion.");
		}
	}

	let backupPath: string | undefined;
	if (fullyDeleted) {
		manifest.themes.splice(themeIndex, 1);
		backupPath = backupThemeDir(profileDir, themeId);
	}

	saveThemeSetup(profileDir, manifest);
	if (removal === "delete" && backupPath) {
		rmSync(backupPath, { recursive: true, force: true });
		backupPath = undefined;
	}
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

	/**
	 * Preserves existing stylesheet settings and adjusts the cascade after
	 * additions or removals.
	 */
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

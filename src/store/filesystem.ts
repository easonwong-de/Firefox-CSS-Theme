import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";

import { stylesheetNames, styleTargets } from "../lib/stylesheets.js";
import type {
	InstalledThemeEntry,
	ThemeMetaManifest,
	UserJsPrefValue,
} from "../types.js";
import {
	createEmptyManifest,
	FXCSS_META_FILENAME,
	getBackupDir,
	getChromeDir,
	getThemesForTarget,
	getThemesStorageDir,
	inspectChromeDir,
	MANAGED_DIR_NAME,
	META_FILENAME,
	THEMES_SUBDIR,
	writeMetaManifest,
} from "./manifest.js";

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
	const ignored = new Set([".DS_Store", MANAGED_DIR_NAME, META_FILENAME]);
	for (const entryName of readdirSync(chromeDir)) {
		if (ignored.has(entryName)) continue;
		renameSync(
			path.join(chromeDir, entryName),
			path.join(backupPath, entryName),
		);
	}
	return { manifest: ensureEmptyManifest(profileDir), backupPath };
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

	const ignored = new Set([".DS_Store", MANAGED_DIR_NAME, META_FILENAME]);
	const entriesToMove = existsSync(chromeDir)
		? readdirSync(chromeDir).filter((entry) => !ignored.has(entry))
		: [];
	for (const entryName of entriesToMove) {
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

function requireUnmanagedChrome(profileDir: string): void {
	if (inspectChromeDir(profileDir).state !== "unmanaged") {
		throw new Error("No unmanaged files found in chrome/.");
	}
}

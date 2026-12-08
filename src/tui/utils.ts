import { inspectChromeDir, readMetaManifest } from "../theme-store.js";

/** Formats an ISO timestamp for terminal display. */
export function formatDate(iso: string): string {
	const parsed = new Date(iso);
	return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString();
}

/** Counts active themes in a Firefox profile directory. */
export function countActiveThemes(profileDir: string): number {
	if (inspectChromeDir(profileDir).state !== "managed") return 0;
	try {
		return readMetaManifest(profileDir).themes.filter(
			(theme) =>
				theme.targets.chrome?.enabled || theme.targets.content?.enabled,
		).length;
	} catch {
		return 0;
	}
}

/** Counts the number of lines in a string. */
export function countLines(value: string): number {
	return value.length === 0 ? 0 : value.split(/\r?\n/).length;
}

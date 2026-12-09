import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { parseGitHubSpec } from "../../protocols/inputs.js";
import { inspectChromeDir, readMetaManifest } from "../../theme-store.js";
import type {
	StyleTarget,
	ThemeMetaManifest,
	ThemeSourceInfo,
} from "../../types.js";

const executeFile = promisify(execFile);

export const targetLabels: Record<StyleTarget, string> = {
	chrome: "userChrome",
	content: "userContent",
};

export function getThemeSourceUrl({
	repoUrl,
	repo,
}: ThemeSourceInfo): URL | undefined {
	for (const source of [repoUrl, repo]) {
		if (!source || !URL.canParse(source)) continue;
		const url = new URL(source);
		if (url.protocol === "https:" || url.protocol === "http:") return url;
	}

	const github = repo ? parseGitHubSpec(repo) : undefined;
	return github
		? new URL(`https://github.com/${github.owner}/${github.repo}`)
		: undefined;
}

export async function openThemeSource(url: URL): Promise<void> {
	if (process.platform === "win32") {
		await executeFile("rundll32.exe", [
			"url.dll,FileProtocolHandler",
			url.href,
		]);
	} else {
		await executeFile(process.platform === "darwin" ? "open" : "xdg-open", [
			url.href,
		]);
	}
}

export function preferredTarget(manifest: ThemeMetaManifest): StyleTarget {
	return manifest.themes.some((theme) => theme.targets.chrome) ||
		!manifest.themes.some((theme) => theme.targets.content)
		? "chrome"
		: "content";
}

/** Formats an ISO timestamp for terminal display. */
export function formatDate(iso: string): string {
	const parsed = new Date(iso);
	return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString();
}

/** Counts active themes in a Firefox profile directory. */
export function countActiveThemes(profileDir: string): number {
	try {
		if (inspectChromeDir(profileDir).state !== "managed") return 0;
		return readMetaManifest(profileDir).themes.filter(
			(theme) =>
				theme.targets.chrome?.enabled || theme.targets.content?.enabled,
		).length;
	} catch {
		return 0;
	}
}

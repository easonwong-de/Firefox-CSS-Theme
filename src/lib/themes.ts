/**
 * Describes installed themes, opens their source locations and refreshes remote
 * themes.
 *
 * @module
 */

import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import type {
	InstalledThemeEntry,
	TargetBinding,
	ThemeSourceInfo,
} from "../types.js";
import { getThemesStorageDir } from "./manifest.js";
import { parseGitHubSpec, resolveRemoteUpdatePayload } from "./sources.js";
import { replaceThemePayloadInPlace } from "./store.js";

export interface ThemeRow {
	entry: InstalledThemeEntry;
	binding: TargetBinding;
}

const executeFile = promisify(execFile);

/**
 * Finds the first valid HTTP source URL or expands a GitHub shorthand
 * reference.
 */
function getRemoteSourceUrl({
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

/** Locates the upstream source or the corresponding local stylesheet. */
export function getThemeSource(
	profileDir: string,
	{ entry, binding }: ThemeRow,
): URL {
	return (
		getRemoteSourceUrl(entry.source) ??
		pathToFileURL(
			entry.source.localPath ??
				join(
					getThemesStorageDir(profileDir),
					entry.id,
					binding.entryFile,
				),
		)
	);
}

/** Opens the theme source with the platform's default URL handler. */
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

/**
 * Formats a valid timestamp in the current locale and preserves unrecognised
 * values.
 */
function formatDate(iso: string): string {
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/** Builds display rows for an installed theme's source, revision and dates. */
export function describeTheme(
	profileDir: string,
	row: ThemeRow,
): [string, string][] {
	const { entry } = row;
	const source = getThemeSource(profileDir, row);
	const ref = [entry.source.ref, entry.source.commit?.slice(0, 7)]
		.filter(Boolean)
		.join(" · ");
	const updated =
		entry.source.type === "remote" || entry.source.repo
			? entry.source.remoteUpdatedAt
			: entry.updatedAt;
	const details: [string, string][] = [
		[
			"Source",
			source.protocol === "file:" ? fileURLToPath(source) : source.href,
		],
	];
	if (ref) details.push(["Ref", ref]);
	if (entry.source.variant) details.push(["Variant", entry.source.variant]);
	details.push(
		["Installed", formatDate(entry.installedAt)],
		["Updated", updated ? formatDate(updated) : "Unavailable"],
	);
	return details;
}

/** Reports whether the installed theme records a remote repository reference. */
export function isUpdatable({ source }: InstalledThemeEntry): boolean {
	return source.type === "remote" && Boolean(source.repo);
}

/**
 * Refreshes a remote theme in place and releases its staged files, even if
 * cancelled.
 */
export async function updateTheme(
	profilePath: string,
	theme: InstalledThemeEntry,
	signal?: AbortSignal,
) {
	if (signal?.aborted) return;
	const target =
		!theme.targets.chrome && theme.targets.content ? "content" : "chrome";
	const payload = await resolveRemoteUpdatePayload(theme.source, target);
	try {
		if (!signal?.aborted)
			return replaceThemePayloadInPlace(profilePath, theme.id, payload);
	} finally {
		payload.cleanup();
	}
}

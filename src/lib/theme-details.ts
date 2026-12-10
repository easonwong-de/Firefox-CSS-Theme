import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { parseGitHubSpec } from "../protocols/inputs.js";
import { getThemesStorageDir } from "../store/manifest.js";
import type {
	InstalledThemeEntry,
	TargetBinding,
	ThemeSourceInfo,
} from "../types.js";

export interface ThemeRow {
	entry: InstalledThemeEntry;
	binding: TargetBinding;
}

const executeFile = promisify(execFile);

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

function formatDate(iso: string): string {
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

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

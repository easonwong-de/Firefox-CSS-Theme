import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { parse } from "postcss";
import { extract } from "tar";

import { stylesheetNames } from "../lib/stylesheets.js";
import type {
	ResolvedThemePayload,
	StyleTarget,
	ThemeSourceInfo,
	ThemeTarget,
} from "../types.js";
import {
	classifyThemeInput,
	type GitHubSpec,
	parseGitHubSpec,
	type ResolveThemeOptions,
} from "./inputs.js";
import {
	resolveDirectoryToPayload,
	resolveInlineCssPayload,
	stageCssEntries,
} from "./resolve.js";
import { getThemeTargetSelection, selectThemeTarget } from "./targets.js";

function cssTarget(fileName: string, requested?: StyleTarget): ThemeTarget {
	if (requested) return requested;
	const lower = fileName.toLowerCase();
	if (lower === stylesheetNames.content.toLowerCase()) return "content";
	if (lower === stylesheetNames.chrome.toLowerCase()) return "chrome";
	return "both";
}

function normaliseRemoteDate(value?: string | null): string | undefined {
	if (!value) return undefined;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

async function fetchGitHubRepoMetadata(
	spec: GitHubSpec,
): Promise<{ ref: string; commit?: string; remoteUpdatedAt?: string }> {
	const headers = { "User-Agent": "firefox-css-theme" };
	let resolvedRef = spec.ref;

	if (!resolvedRef) {
		try {
			const repoRes = await fetch(
				`https://api.github.com/repos/${spec.owner}/${spec.repo}`,
				{ headers: headers },
			);
			if (repoRes.ok) {
				const repoJson = (await repoRes.json()) as {
					default_branch?: string;
				};
				resolvedRef = repoJson.default_branch;
			}
		} catch {
			resolvedRef = undefined;
		}
	}

	const refToQuery = resolvedRef || "HEAD";
	let commit: string | undefined;
	let remoteUpdatedAt: string | undefined;
	try {
		const commitRes = await fetch(
			`https://api.github.com/repos/${spec.owner}/${spec.repo}/commits/${encodeURIComponent(refToQuery)}`,
			{ headers: headers },
		);
		if (commitRes.ok) {
			const commitJson = (await commitRes.json()) as {
				sha?: string;
				commit?: { committer?: { date?: string } };
			};
			commit = commitJson.sha;
			remoteUpdatedAt = normaliseRemoteDate(
				commitJson.commit?.committer?.date,
			);
		}
	} catch {
		commit = undefined;
	}

	return {
		ref: resolvedRef || "HEAD",
		commit: commit,
		remoteUpdatedAt: remoteUpdatedAt,
	};
}

/** Downloads a GitHub repository tarball and resolves its theme payload. */
export async function resolveRemoteGitHubTheme(
	spec: GitHubSpec,
	options: ResolveThemeOptions = {},
): Promise<ResolvedThemePayload> {
	const { ref, commit, remoteUpdatedAt } =
		await fetchGitHubRepoMetadata(spec);
	const archiveRef = commit ?? ref;
	const tarballUrl = `https://codeload.github.com/${spec.owner}/${spec.repo}/tar.gz/${encodeURIComponent(archiveRef)}`;

	const response = await fetch(tarballUrl, {
		headers: { "User-Agent": "firefox-css-theme" },
	});
	if (!response.ok) {
		throw new Error(
			`Failed to download ${spec.owner}/${spec.repo} (${response.status} ${response.statusText}).`,
		);
	}

	const workDir = mkdtempSync(path.join(os.tmpdir(), "fct-gh-"));
	const tgzPath = path.join(workDir, "repo.tar.gz");
	const extractDir = path.join(workDir, "repo");

	try {
		mkdirSync(extractDir, { recursive: true });
		writeFileSync(tgzPath, Buffer.from(await response.arrayBuffer()));
		await extract({ file: tgzPath, cwd: extractDir, strip: 1 });

		return await resolveDirectoryToPayload(extractDir, options, {
			type: "remote",
			repo: `${spec.owner}/${spec.repo}`,
			repoUrl: `https://github.com/${spec.owner}/${spec.repo}`,
			ref: spec.ref || (ref !== "HEAD" ? ref : undefined),
			commit: commit,
			remoteUpdatedAt: remoteUpdatedAt,
		});
	} finally {
		rmSync(workDir, { recursive: true, force: true });
	}
}

/** Fetches a raw CSS theme URL into a staged payload. */
export async function resolveRemoteUrlTheme(
	rawUrl: string,
	options: ResolveThemeOptions = {},
): Promise<ResolvedThemePayload> {
	const response = await fetch(rawUrl, {
		headers: { "User-Agent": "firefox-css-theme" },
	});
	if (!response.ok) {
		throw new Error(
			`Failed to fetch ${rawUrl} (${response.status} ${response.statusText}).`,
		);
	}

	const parsedUrl = new URL(rawUrl);
	const fileName = path.basename(parsedUrl.pathname);
	const target = cssTarget(fileName, options.target);

	const stagingDir = mkdtempSync(path.join(os.tmpdir(), "fct-url-"));
	const entries = stageCssEntries(stagingDir, await response.text(), target);

	const label = path.basename(parsedUrl.pathname) || parsedUrl.hostname;
	return {
		name: label,
		source: {
			type: "remote",
			protocol: "raw",
			repo: label,
			repoUrl: rawUrl,
			remoteUpdatedAt: normaliseRemoteDate(
				response.headers.get("last-modified"),
			),
		},
		stagingDir: stagingDir,
		...entries,
		warnings: [],
		cleanup: () => rmSync(stagingDir, { recursive: true, force: true }),
	};
}

/** Fetches the latest payload for a previously installed remote theme. */
export async function resolveRemoteUpdatePayload(
	source: ThemeSourceInfo,
	target?: StyleTarget,
): Promise<ResolvedThemePayload> {
	if (source.type !== "remote") {
		throw new Error("Only remote themes can be updated.");
	}

	if (source.protocol === "raw" && source.repoUrl) {
		return await resolveRemoteUrlTheme(source.repoUrl, { target: target });
	}
	if (!source.repo) {
		throw new Error("Theme has no remote repository reference.");
	}

	const spec = parseGitHubSpec(
		source.ref ? `${source.repo}#${source.ref}` : source.repo,
	);
	if (!spec) throw new Error(`Invalid GitHub repo "${source.repo}".`);
	return await resolveRemoteGitHubTheme(spec, { variant: source.variant });
}

/**
 * Resolves and stages a theme, applying an explicit or prompted stylesheet
 * selection.
 */
export async function resolveThemeInput(
	options: ResolveThemeOptions = {},
	classified = classifyThemeInput(
		options.source,
		options.css,
		options.target,
	),
): Promise<ResolvedThemePayload> {
	const payload = await stageThemeInput(options, classified);
	try {
		if (
			options.variant !== undefined &&
			payload.source.protocol !== "ffcss"
		) {
			throw new Error("This theme does not provide ffcss variants.");
		}
		const selection = getThemeTargetSelection(classified, payload);
		if (selection.sharedEntry) {
			parse(
				readFileSync(
					path.join(payload.stagingDir, selection.sharedEntry),
					"utf8",
				),
			);
		}
		const target =
			options.target ??
			(options.chooseTarget && selection.options.length > 0
				? await options.chooseTarget(
						selection.options,
						selection.suggested,
					)
				: undefined);
		return target
			? selectThemeTarget(payload, target, selection.sharedEntry)
			: payload;
	} catch (error) {
		payload.cleanup();
		throw error;
	}
}

async function stageThemeInput(
	options: ResolveThemeOptions,
	classified: ReturnType<typeof classifyThemeInput>,
): Promise<ResolvedThemePayload> {
	if (classified.kind === "inline") {
		return resolveInlineCssPayload(
			classified.css,
			options.target ?? "both",
		);
	}
	if (classified.kind === "url") {
		return await resolveRemoteUrlTheme(classified.url, options);
	}
	if (classified.kind === "remote") {
		return await resolveRemoteGitHubTheme(classified.github, options);
	}

	const stats = statSync(classified.targetPath);
	if (stats.isFile()) {
		return resolveInlineCssPayload(
			readFileSync(classified.targetPath, "utf8"),
			cssTarget(path.basename(classified.targetPath), options.target),
			classified.targetPath,
		);
	}

	return await resolveDirectoryToPayload(classified.targetPath, options, {
		type: "local",
		localPath: classified.targetPath,
	});
}

import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { extract } from "tar";

import type {
	ResolvedThemePayload,
	StyleTarget,
	ThemeSourceInfo,
} from "../types.js";
import {
	classifyThemeInput,
	type GistSpec,
	type GitHubSpec,
	parseGistSpec,
	parseGitHubSpec,
	type ResolveThemeOptions,
} from "./inputs.js";
import {
	resolveDirectoryToPayload,
	resolveInlineCssPayload,
} from "./resolve.js";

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

/** Downloads a GitHub Gist and resolves its theme files. */
export async function resolveRemoteGistTheme(
	spec: GistSpec,
	options: ResolveThemeOptions = {},
): Promise<ResolvedThemePayload> {
	const response = await fetch(
		`https://api.github.com/gists/${encodeURIComponent(spec.gistId)}`,
		{ headers: { "User-Agent": "firefox-css-theme" } },
	);
	if (!response.ok) {
		throw new Error(
			`Failed to fetch theme source (${response.status} ${response.statusText}).`,
		);
	}

	const gistJson = (await response.json()) as {
		html_url?: string;
		updated_at?: string;
		owner?: { login?: string };
		history?: Array<{ version?: string; committed_at?: string }>;
		files?: Record<string, { filename?: string; content?: string }>;
	};

	const workDir = mkdtempSync(path.join(os.tmpdir(), "fct-gist-"));
	try {
		const files = Object.values(gistJson.files || {});
		for (const file of files) {
			if (!file.filename || typeof file.content !== "string") continue;
			writeFileSync(
				path.join(workDir, path.basename(file.filename)),
				file.content,
				"utf8",
			);
		}

		const hasStandardEntry =
			existsSync(path.join(workDir, "userChrome.css")) ||
			existsSync(path.join(workDir, "userContent.css")) ||
			existsSync(path.join(workDir, "ffcss.yaml")) ||
			existsSync(path.join(workDir, "ffcss.yml"));

		if (!hasStandardEntry) {
			const cssFile = files.find((f) =>
				f.filename?.toLowerCase().endsWith(".css"),
			);
			if (cssFile?.filename && typeof cssFile.content === "string") {
				const targetEntry =
					options.target === "content"
						? "userContent.css"
						: "userChrome.css";
				writeFileSync(
					path.join(workDir, targetEntry),
					cssFile.content,
					"utf8",
				);
			}
		}

		const owner = spec.owner || gistJson.owner?.login;
		const displayRepo = owner
			? `${owner}/${spec.gistId}`
			: `gist/${spec.gistId}`;
		return await resolveDirectoryToPayload(workDir, options, {
			type: "remote",
			repo: displayRepo,
			repoUrl:
				gistJson.html_url || `https://gist.github.com/${displayRepo}`,
			commit: gistJson.history?.[0]?.version,
			remoteUpdatedAt: normaliseRemoteDate(
				gistJson.history?.[0]?.committed_at ?? gistJson.updated_at,
			),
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
	const fileName = path.basename(parsedUrl.pathname).toLowerCase();
	const target: StyleTarget =
		options.target ||
		(fileName === "usercontent.css" ? "content" : "chrome");
	const entryFile =
		target === "content" ? "userContent.css" : "userChrome.css";

	const stagingDir = mkdtempSync(path.join(os.tmpdir(), "fct-url-"));
	writeFileSync(
		path.join(stagingDir, entryFile),
		await response.text(),
		"utf8",
	);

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
		chromeEntry: target === "chrome" ? entryFile : undefined,
		contentEntry: target === "content" ? entryFile : undefined,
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

	const gistSpec = source.repoUrl ? parseGistSpec(source.repoUrl) : undefined;
	if (gistSpec) {
		return await resolveRemoteGistTheme(gistSpec, {
			variant: source.variant,
			target: target,
		});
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
 * Resolves any classified input (local, GitHub remote, URL, or inline CSS) into
 * a staged payload.
 */
export async function resolveThemeInput(
	options: ResolveThemeOptions = {},
): Promise<ResolvedThemePayload> {
	const classified = classifyThemeInput(
		options.source,
		options.css,
		options.target || "chrome",
	);

	if (classified.kind === "inline") {
		return resolveInlineCssPayload(classified.css, classified.target);
	}
	if (classified.kind === "gist") {
		return await resolveRemoteGistTheme(classified.gist, options);
	}
	if (classified.kind === "url") {
		return await resolveRemoteUrlTheme(classified.url, options);
	}
	if (classified.kind === "remote") {
		return await resolveRemoteGitHubTheme(classified.github, options);
	}

	const stats = statSync(classified.targetPath);
	if (stats.isFile()) {
		const inferredTarget: StyleTarget =
			options.target ||
			(path.basename(classified.targetPath).toLowerCase() ===
			"usercontent.css"
				? "content"
				: "chrome");
		return resolveInlineCssPayload(
			readFileSync(classified.targetPath, "utf8"),
			inferredTarget,
			classified.targetPath,
		);
	}

	return await resolveDirectoryToPayload(classified.targetPath, options, {
		type: "local",
		localPath: classified.targetPath,
	});
}

/**
 * Classifies local and remote theme sources, fetches remote themes and selects
 * userChrome and userContent targets.
 *
 * @module
 */

import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import os, { homedir } from "node:os";
import path, { basename } from "node:path";

import { parse } from "postcss";
import { extract } from "tar";

import type {
	ResolvedThemePayload,
	StyleTarget,
	ThemeSourceInfo,
	ThemeTarget,
} from "../types.js";
import {
	resolveDirectoryToPayload,
	resolveInlineCssPayload,
	stageCssEntries,
} from "./bundles.js";
import { stylesheetNames, styleTargets, targetLabels } from "./stylesheets.js";

export interface GitHubSpec {
	owner: string;
	repo: string;
	ref?: string;
}

export type ClassifiedThemeInput =
	| { kind: "local"; targetPath: string }
	| { kind: "remote"; github: GitHubSpec }
	| { kind: "url"; url: string; target: StyleTarget }
	| { kind: "inline"; css: string; target: StyleTarget };

export interface ResolveThemeOptions {
	source?: string;
	css?: string;
	target?: StyleTarget;
	variant?: string;
	chooseTarget?: (
		targets: readonly ThemeTarget[],
		suggested: ThemeTarget,
	) => Promise<ThemeTarget>;
	chooseVariant?: (variants: string[]) => Promise<string>;
}

/** Parses a GitHub repository reference from shorthand or URL formats. */
export function parseGitHubSpec(input: string): GitHubSpec | undefined {
	const trimmed = input.trim();
	if (!trimmed || /\s/.test(trimmed)) return undefined;

	const urlMatch = trimmed.match(
		/^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:\/tree\/([^/#?]+))?(?:\/)?$/i,
	);
	if (urlMatch?.[1] && urlMatch[2]) {
		return { owner: urlMatch[1], repo: urlMatch[2], ref: urlMatch[3] };
	}

	const withoutPrefix = trimmed.startsWith("github:")
		? trimmed.slice("github:".length)
		: trimmed;
	if (
		withoutPrefix.startsWith(".") ||
		withoutPrefix.startsWith("/") ||
		withoutPrefix.startsWith("~")
	) {
		return undefined;
	}

	const shortMatch = withoutPrefix.match(
		/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:[#@]([^\s]+))?$/,
	);
	if (!shortMatch?.[1] || !shortMatch[2]) return undefined;
	return {
		owner: shortMatch[1],
		repo: shortMatch[2].replace(/\.git$/i, ""),
		ref: shortMatch[3],
	};
}

/**
 * Detects CSS punctuation and directives in input that did not match a path or
 * URL.
 */
function looksLikeCssSnippet(value: string): boolean {
	return (
		value.includes("{") ||
		value.includes("}") ||
		value.includes(";") ||
		value.includes("/*") ||
		value.includes("@import") ||
		value.includes("@namespace") ||
		value.includes("\n")
	);
}

/**
 * Classifies a CLI or TUI theme input into a local path, GitHub repository,
 * URL, or CSS snippet.
 */
export function classifyThemeInput(
	input?: string,
	explicitCss?: string,
	target: StyleTarget = "chrome",
): ClassifiedThemeInput {
	if (explicitCss !== undefined) {
		return { kind: "inline", css: explicitCss, target: target };
	}

	const trimmed = input?.trim();
	if (!trimmed || trimmed === ".") {
		return { kind: "local", targetPath: process.cwd() };
	}

	const resolvedLocal =
		trimmed === "~"
			? homedir()
			: trimmed.startsWith("~/")
				? path.resolve(homedir(), trimmed.slice(2))
				: path.resolve(trimmed);
	if (existsSync(resolvedLocal)) {
		return { kind: "local", targetPath: resolvedLocal };
	}

	const github = parseGitHubSpec(trimmed);
	if (github) return { kind: "remote", github: github };

	if (/^https?:\/\/\S+$/i.test(trimmed)) {
		return { kind: "url", url: trimmed, target: target };
	}
	if (looksLikeCssSnippet(trimmed)) {
		return { kind: "inline", css: trimmed, target: target };
	}
	if (
		trimmed.startsWith(".") ||
		trimmed.startsWith("/") ||
		trimmed.startsWith("~")
	) {
		throw new Error(`Local path does not exist: ${resolvedLocal}`);
	}
	throw new Error(
		`Could not interpret "${trimmed}" as a local path, GitHub user/repo, URL, or CSS snippet.`,
	);
}

/** Identifies one stylesheet that can bind to either target. */
function getSharedEntry(
	input: ClassifiedThemeInput,
	payload: ResolvedThemePayload,
): string | undefined {
	if (
		payload.chromeEntry &&
		payload.contentEntry &&
		payload.chromeEntry !== payload.contentEntry
	) {
		return undefined;
	}
	const filename =
		input.kind === "url"
			? new URL(input.url).pathname
			: input.kind === "local" && statSync(input.targetPath).isFile()
				? input.targetPath
				: undefined;
	const shared =
		input.kind === "inline" ||
		payload.source.targetSelection === "shared" ||
		Boolean(
			filename &&
			!/^user(chrome|content)\.css$/i.test(basename(filename)),
		);
	return shared ? (payload.chromeEntry ?? payload.contentEntry) : undefined;
}

/**
 * Returns the available userChrome and userContent choices and the suggested
 * default.
 */
export function getThemeTargetSelection(
	input: ClassifiedThemeInput,
	payload: ResolvedThemePayload,
): {
	options: readonly ThemeTarget[];
	suggested: ThemeTarget;
	sharedEntry?: string;
} {
	const targets: StyleTarget[] = styleTargets.filter(
		(target) => payload[`${target}Entry`],
	);
	const sharedEntry = getSharedEntry(input, payload);
	if (targets.length < 2) {
		return { options: [], suggested: targets[0] ?? "chrome", sharedEntry };
	}
	return { options: ["both", ...targets], suggested: "both", sharedEntry };
}

/**
 * Restricts a payload to userChrome or userContent and records the choice for
 * updates.
 */
export function selectThemeTarget(
	payload: ResolvedThemePayload,
	target: ThemeTarget,
	sharedEntry?: string,
): ResolvedThemePayload {
	if (target === "both") return payload;

	const entry = sharedEntry ?? payload[`${target}Entry`];
	if (!entry)
		throw new Error(
			`The theme does not provide ${targetLabels[target]} CSS.`,
		);
	return {
		...payload,
		source: {
			...payload.source,
			targetSelection: sharedEntry ? "shared" : "fixed",
		},
		chromeEntry: target === "chrome" ? entry : undefined,
		contentEntry: target === "content" ? entry : undefined,
	};
}

/**
 * Uses the requested target or infers it from a conventional Firefox stylesheet
 * filename.
 */
function cssTarget(fileName: string, requested?: StyleTarget): ThemeTarget {
	if (requested) return requested;
	const lower = fileName.toLowerCase();
	if (lower === stylesheetNames.content.toLowerCase()) return "content";
	if (lower === stylesheetNames.chrome.toLowerCase()) return "chrome";
	return "both";
}

/** Converts valid remote timestamps to ISO format and omits invalid values. */
function normaliseRemoteDate(value?: string | null): string | undefined {
	if (!value) return undefined;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Looks up the ref and commit metadata, falling back to HEAD when needed. */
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

/** Resolves and stages a theme for the chosen userChrome or userContent targets. */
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

/** Stages a classified source using the resolver for its input kind. */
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

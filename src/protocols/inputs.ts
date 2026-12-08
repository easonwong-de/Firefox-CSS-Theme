import { existsSync } from "node:fs";
import path from "node:path";

import type { StyleTarget, UserJsPrefValue } from "../types.js";

export interface GitHubSpec {
	owner: string;
	repo: string;
	ref?: string;
}

export interface GistSpec {
	owner?: string;
	gistId: string;
}

export type ClassifiedThemeInput =
	| { kind: "local"; targetPath: string }
	| { kind: "remote"; github: GitHubSpec }
	| { kind: "gist"; gist: GistSpec; target: StyleTarget }
	| { kind: "url"; url: string; target: StyleTarget }
	| { kind: "inline"; css: string; target: StyleTarget };

export interface ResolveThemeOptions {
	source?: string;
	css?: string;
	target?: StyleTarget;
	variant?: string;
	chooseVariant?: (variants: string[]) => Promise<string>;
}

/** Parses user_pref("key", value) calls from a Firefox user.js file. */
export function parseUserJsPreferences(
	content: string,
): Record<string, UserJsPrefValue> {
	const prefs: Record<string, UserJsPrefValue> = {};
	const regex =
		/user_pref\s*\(\s*["']([^"']+)["']\s*,\s*(true|false|-?\d+(?:\.\d+)?|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*\)\s*;?/g;

	let match: RegExpExecArray | null;
	while ((match = regex.exec(content)) !== null) {
		const key = match[1];
		const rawVal = match[2];
		if (!key || !rawVal) continue;
		if (rawVal === "true") {
			prefs[key] = true;
		} else if (rawVal === "false") {
			prefs[key] = false;
		} else if (/^-?\d+(?:\.\d+)?$/.test(rawVal)) {
			prefs[key] = Number(rawVal);
		} else {
			try {
				const normalised = rawVal.startsWith("'")
					? `"${rawVal.slice(1, -1).replace(/"/g, '\\"')}"`
					: rawVal;
				prefs[key] = JSON.parse(normalised) as string;
			} catch {
				prefs[key] = rawVal.slice(1, -1);
			}
		}
	}
	return prefs;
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

/** Parses a GitHub Gist URL into its optional owner and gist ID. */
export function parseGistSpec(input: string): GistSpec | undefined {
	const trimmed = input.trim();
	if (!trimmed || /\s/.test(trimmed)) return undefined;

	const twoSegment = trimmed.match(
		/^https?:\/\/gist\.github\.com\/([A-Za-z0-9_.-]+)\/([a-f0-9]+)(?:\/raw.*|\/)?$/i,
	);
	if (twoSegment?.[1] && twoSegment[2]) {
		return { owner: twoSegment[1], gistId: twoSegment[2] };
	}

	const oneSegment = trimmed.match(
		/^https?:\/\/gist\.github\.com\/([a-f0-9]+)(?:\/raw.*|\/)?$/i,
	);
	if (oneSegment?.[1]) return { gistId: oneSegment[1] };
	return undefined;
}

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

/** Classifies a CLI or TUI theme input into local, remote, URL, or inline CSS. */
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

	const resolvedLocal = path.resolve(process.cwd(), trimmed);
	if (existsSync(resolvedLocal)) {
		return { kind: "local", targetPath: resolvedLocal };
	}

	const gist = parseGistSpec(trimmed);
	if (gist) return { kind: "gist", gist: gist, target: target };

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

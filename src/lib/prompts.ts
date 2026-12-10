/**
 * Handles terminal prompt cancellation and theme source choices.
 *
 * @module
 */

import { isCancel } from "@clack/prompts";

import type { ClassifiedThemeInput } from "./sources.js";

export class PromptCancelled extends Error {
	/** Creates the error raised when the user cancels a terminal prompt. */
	constructor() {
		super("Operation cancelled.");
	}
}

/** Checks that both terminal streams are interactive. */
export function canPrompt(): boolean {
	return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

/** Returns a Clack prompt result or throws when the user cancels it. */
export function promptValue<T>(value: T): Exclude<T, symbol> {
	if (isCancel(value)) throw new PromptCancelled();
	return value as Exclude<T, symbol>;
}

export interface ThemeSourceChoice {
	id: "github" | "url" | "local" | "css";
	label: string;
	example: string;
}

export const themeSources: readonly ThemeSourceChoice[] = [
	{ id: "github", label: "GitHub repository", example: "owner/repo" },
	{ id: "url", label: "URL", example: "https://gist.github.com/owner/id" },
	{ id: "local", label: "Local folder or file", example: process.cwd() },
	{
		id: "css",
		label: "CSS snippet",
		example: "#TabsToolbar { opacity: 0.9 }",
	},
];

/**
 * Checks the value against the selected GitHub, URL or local source
 * constraints.
 */
export function validateSourceKind(
	source: ThemeSourceChoice,
	value: string,
	input: ClassifiedThemeInput,
): void {
	if (
		(source.id === "github" && input.kind !== "remote") ||
		(source.id === "url" && !/^https?:\/\//i.test(value)) ||
		(source.id === "local" && input.kind !== "local")
	) {
		throw new Error(`Enter a valid ${source.label}.`);
	}
}

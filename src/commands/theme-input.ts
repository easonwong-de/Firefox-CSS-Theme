import { multiline, select, text } from "@clack/prompts";

import { chooseThemeVariant, promptValue } from "../lib/prompts.js";
import {
	type ThemeSourceChoice,
	themeSources,
	validateSourceKind,
} from "../lib/theme-sources.js";
import { classifyThemeInput, resolveThemeInput } from "../theme-protocols.js";
import type { ThemeInputOptions } from "../types.js";

export async function collectThemeInput(
	options: ThemeInputOptions,
	interactive: boolean,
): Promise<ThemeInputOptions> {
	if (options.source !== undefined && options.css !== undefined) {
		throw new Error("Specify a source or --css.");
	}
	if (
		!interactive ||
		options.source !== undefined ||
		options.css !== undefined
	)
		return options;

	const source = promptValue(
		await select<ThemeSourceChoice | "cwd">({
			message: "Choose a theme source",
			options: [
				...themeSources.map((source) => ({
					value: source,
					label: source.label,
				})),
				{ value: "cwd" as const, label: "Current directory" },
			],
		}),
	);
	if (source === "cwd") return { ...options, source: "." };
	if (source.id === "css") {
		const css = promptValue(
			await multiline({
				message: source.label,
				validate: (value) => (value?.trim() ? undefined : "Enter CSS."),
			}),
		);
		return { ...options, css };
	}

	const value = promptValue(
		await text({
			message: source.label,
			placeholder: source.example,
			validate: (value) => {
				if (!value?.trim()) return "Enter a value.";
				try {
					validateSourceKind(
						source,
						value.trim(),
						classifyThemeInput(value),
					);
				} catch (error) {
					return error instanceof Error
						? error.message
						: String(error);
				}
			},
		}),
	);
	return { ...options, source: value };
}

export function resolveCommandTheme(
	options: ThemeInputOptions,
	interactive: boolean,
) {
	const { source, css, target, variant } = options;
	return resolveThemeInput({
		source,
		css,
		target: target === "both" ? undefined : target,
		variant,
		chooseVariant: interactive ? chooseThemeVariant : undefined,
	});
}

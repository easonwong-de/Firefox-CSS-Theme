import type { ClassifiedThemeInput } from "../protocols/inputs.js";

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

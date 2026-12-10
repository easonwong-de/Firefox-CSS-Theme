import type { ThemeInputOptions } from "../types.js";
import { resolveThemeInput } from "./sources.js";

/** Stages a theme using command options and the default ffcss variant. */
export function resolveCommandTheme(options: ThemeInputOptions) {
	const { source, css, target, variant } = options;
	if (source !== undefined && css !== undefined) {
		throw new Error("Specify a source or --css.");
	}
	if (source !== undefined && !source.trim()) {
		throw new Error("Specify a theme source.");
	}
	if (css !== undefined && !css.trim()) {
		throw new Error("Specify CSS with --css.");
	}
	return resolveThemeInput({
		source,
		css,
		target: target === "both" ? undefined : target,
		variant,
	});
}

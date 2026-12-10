import { log } from "@clack/prompts";

import { resolveManagedSelection } from "../lib/management.js";
import { targetLabels } from "../lib/stylesheets.js";
import {
	describeTheme,
	getThemeSource,
	openThemeSource,
} from "../lib/themes.js";
import type { ListCommandOptions } from "../types.js";

/** Prints a theme's details or opens its source. */
export async function infoCommand(
	selector: string,
	options: ListCommandOptions & { open?: boolean } = {},
): Promise<void> {
	const { profile, item } = await resolveManagedSelection(selector, options);
	if (options.open) {
		await openThemeSource(getThemeSource(profile.path, item));
	} else {
		log.info(
			`${item.entry.name} (${item.entry.id}) · ${targetLabels[item.target]} · ${item.binding.enabled ? "enabled" : "disabled"}`,
		);
		for (const [label, value] of describeTheme(profile.path, item)) {
			log.message(`  ${label}: ${value}`);
		}
	}
}

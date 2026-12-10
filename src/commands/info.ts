import { resolveManagedSelection } from "../lib/management.js";
import { paint, print } from "../lib/output.js";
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
		return;
	}
	const status = item.binding.enabled
		? ""
		: ` ${paint("yellow", "disabled")}`;
	print(
		`${paint("bold", item.entry.name)} ${paint("dim", targetLabels[item.target])}${status}`,
	);
	for (const [label, value] of describeTheme(profile.path, item)) {
		print(`${paint("dim", `${label}:`)} ${value}`);
	}
}

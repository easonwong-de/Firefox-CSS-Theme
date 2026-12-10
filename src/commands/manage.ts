import { log } from "@clack/prompts";

import { resolveManagedSelection } from "../lib/management.js";
import { getNumberedTargetItems } from "../lib/manifest.js";
import { moveTargetOrder, setThemeEnabled } from "../lib/store.js";
import { targetLabels } from "../lib/stylesheets.js";
import type { ListCommandOptions, ToggleCommandOptions } from "../types.js";

/** Enables or disables a numbered theme. */
export async function toggleCommand(
	selector: string,
	enabled: boolean,
	options: ToggleCommandOptions = {},
): Promise<void> {
	const {
		profile,
		item: { entry, target },
	} = await resolveManagedSelection(selector, options);
	setThemeEnabled(profile.path, entry.id, enabled, target);
	log.success(
		`${enabled ? "Enabled" : "Disabled"} "${entry.name}" (${targetLabels[target]}) in profile "${profile.name}".`,
	);
}

/** Moves a theme one position in userChrome or userContent. */
export async function moveCommand(
	selector: string,
	options: ListCommandOptions & { direction?: "up" | "down" },
): Promise<void> {
	const { direction } = options;
	if (!direction) throw new Error("Specify --up or --down.");
	const { profile, item } = await resolveManagedSelection(selector, options);

	const next = moveTargetOrder(
		profile.path,
		item.entry.id,
		item.target,
		direction,
	);
	const previousOrder = item.binding.order;
	const items = getNumberedTargetItems(next, item.target);
	const index = items.findIndex(({ entry }) => entry.id === item.entry.id);
	log.info(
		items[index]?.binding.order === previousOrder
			? `"${item.entry.name}" is already at that end of ${targetLabels[item.target]}.`
			: `Moved "${item.entry.name}" to position ${index + 1} of ${items.length} in ${targetLabels[item.target]}.`,
	);
}

/** Moves, enables, or disables one theme. */
export async function manageCommand(
	selector: string,
	options: ListCommandOptions & {
		up?: boolean;
		down?: boolean;
		enable?: boolean;
		disable?: boolean;
	} = {},
): Promise<void> {
	const actions = (
		[
			options.up ? "up" : undefined,
			options.down ? "down" : undefined,
			options.enable ? "enable" : undefined,
			options.disable ? "disable" : undefined,
		] as const
	).filter((action) => action !== undefined);
	if (actions.length !== 1) {
		throw new Error("Specify one of --up, --down, --enable, or --disable.");
	}
	const action = actions[0];
	if (action === "enable" || action === "disable") {
		await toggleCommand(selector, action === "enable", options);
	} else {
		await moveCommand(selector, { ...options, direction: action });
	}
}

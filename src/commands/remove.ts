import { log } from "@clack/prompts";

import { resolveManagedSelection } from "../lib/management.js";
import { removeThemeTarget } from "../lib/store.js";
import { targetLabels } from "../lib/stylesheets.js";
import type { RemoveCommandOptions } from "../types.js";

/** Removes a theme from userChrome or userContent. */
export async function removeCommand(
	selector: string,
	options: RemoveCommandOptions = {},
): Promise<void> {
	const {
		profile,
		item: { entry, target },
	} = await resolveManagedSelection(selector, options);
	const removal = options.delete ? "delete" : "backup";
	const { fullyDeleted, backupPath } = removeThemeTarget(
		profile.path,
		entry.id,
		target,
		removal,
	);
	if (!fullyDeleted) {
		log.success(
			`Removed "${entry.name}" from ${targetLabels[target]} in profile "${profile.name}".`,
		);
	} else if (removal === "delete") {
		log.success(`Permanently deleted files for "${entry.name}".`);
	} else {
		log.success(
			`Moved "${entry.name}" to ${backupPath ?? "the backup folder"}.`,
		);
	}
}

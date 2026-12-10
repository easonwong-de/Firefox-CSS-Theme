import { resolveManagedSelection } from "../lib/management.js";
import { success } from "../lib/output.js";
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
		success(`Removed "${entry.name}" from ${targetLabels[target]}.`);
	} else if (removal === "delete") {
		success(`Deleted "${entry.name}".`);
	} else {
		success(
			`Removed "${entry.name}", backup in ${backupPath ?? "the backup folder"}.`,
		);
	}
}

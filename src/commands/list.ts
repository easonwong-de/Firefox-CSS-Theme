import { inspectTargetProfile } from "../lib/management.js";
import { getNumberedTargetItems, readMetaManifest } from "../lib/manifest.js";
import { note, paint, print } from "../lib/output.js";
import { listProfiles } from "../lib/profiles.js";
import { targetLabels } from "../lib/stylesheets.js";
import type { ListCommandOptions } from "../types.js";

/** Lists detected Firefox profiles. */
export async function listProfileSummaries(): Promise<void> {
	const profiles = listProfiles();
	if (profiles.length === 0) {
		note("No Firefox profiles found.");
		return;
	}
	for (const [index, profile] of profiles.entries()) {
		const badge = profile.isDefault ? ` ${paint("cyan", "default")}` : "";
		print(`${index + 1} ${profile.name}${badge}`);
	}
}

/** Lists numbered profiles or the installed themes in cascade order. */
export async function listCommand(
	options: ListCommandOptions = {},
): Promise<void> {
	if (options.profile === undefined) {
		if (options.target)
			throw new Error("--target requires --profile <number>.");
		return listProfileSummaries();
	}

	const { path, state } = await inspectTargetProfile(options);
	const items =
		state === "empty"
			? []
			: getNumberedTargetItems(readMetaManifest(path), options.target);
	if (items.length === 0) {
		note("No themes installed.");
		return;
	}
	for (const { index, entry, binding, target } of items) {
		const label = options.target
			? ""
			: ` ${paint("dim", targetLabels[target])}`;
		const status = binding.enabled ? "" : ` ${paint("yellow", "disabled")}`;
		print(`${index} ${entry.name}${label}${status}`);
	}
}

import { log } from "@clack/prompts";

import { resolveManagedProfile } from "../lib/management.js";
import { resolveTargetSelection } from "../lib/manifest.js";
import { isUpdatable, updateTheme } from "../lib/themes.js";
import type { InstalledThemeEntry, UpdateCommandOptions } from "../types.js";

/** Updates one remote theme or all remote themes in the profile. */
export async function updateCommand(
	selector?: string,
	options: UpdateCommandOptions = {},
): Promise<void> {
	const profile = await resolveManagedProfile(options);
	const remoteThemes = profile.manifest.themes.filter(isUpdatable);
	let themes: InstalledThemeEntry[];
	if (selector !== undefined) {
		const { entry } = resolveTargetSelection(profile.manifest, selector);
		if (!isUpdatable(entry))
			throw new Error(`"${entry.name}" has no remote source to update.`);
		themes = [entry];
	} else {
		themes = remoteThemes;
	}
	if (themes.length === 0) {
		log.info("No remote themes found to update.");
		return;
	}

	for (const theme of themes) {
		await updateTheme(profile.path, theme);
		log.success(`Updated "${theme.name}" in profile "${profile.name}".`);
	}
}

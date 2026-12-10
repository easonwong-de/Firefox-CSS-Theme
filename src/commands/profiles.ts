import { log } from "@clack/prompts";

import { listProfiles } from "../lib/profiles.js";
import { countActiveThemes } from "../theme-store.js";

/** Lists detected Firefox profiles and their active theme counts. */
export async function profilesCommand(): Promise<void> {
	const profiles = listProfiles();
	if (profiles.length === 0) {
		log.warn(
			"No Firefox profiles detected in the default configuration directory.",
		);
		return;
	}

	log.info("Detected Firefox profiles:");
	for (const [index, profile] of profiles.entries()) {
		const defaultBadge = profile.isDefault ? " (default)" : "";
		let count: number | undefined;
		try {
			count = countActiveThemes(profile.path);
		} catch (error) {
			log.warn(
				`Could not read themes for "${profile.name}": ${error instanceof Error ? error.message : String(error)}`,
			);
		}
		const active =
			count === undefined
				? "active count unavailable"
				: `${count} active`;
		log.message(
			`  ${index + 1} ${profile.name}${defaultBadge} · ${active}\n    ${profile.path}`,
		);
	}
}

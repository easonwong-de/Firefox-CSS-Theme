import { log } from "@clack/prompts";

import { resolveCommandTheme } from "../lib/input.js";
import { inspectChromeDir } from "../lib/manifest.js";
import { resolveTargetProfile } from "../lib/profiles.js";
import { applyThemePayload, handleUnmanagedChrome } from "../lib/store.js";
import { styleTargets, targetLabels } from "../lib/stylesheets.js";
import type { InstallCommandOptions } from "../types.js";

/** Appends a theme by default or replaces the managed setup on request. */
export async function installCommand(
	options: InstallCommandOptions = {},
): Promise<void> {
	if (options.delete && !options.overwrite) {
		throw new Error("--delete requires --overwrite.");
	}
	const { name, path } = await resolveTargetProfile(options.profileName);
	const { state } = inspectChromeDir(path);
	const payload = await resolveCommandTheme(options);
	try {
		if (inspectChromeDir(path).state !== state) {
			throw new Error(
				"The profile changed during installation. Run install again.",
			);
		}

		if (state === "unmanaged") {
			log.success(handleUnmanagedChrome(path, options.unmanaged).message);
		}
		const { entry, manifest, backupPath } = applyThemePayload(
			path,
			payload,
			options.overwrite && state !== "unmanaged" ? "install" : "add",
			options.delete ? "delete" : "backup",
		);
		if (backupPath) log.success(`Moved existing themes to ${backupPath}.`);
		for (const warning of payload.warnings) log.warn(warning);
		const targets = styleTargets
			.filter((target) => entry.targets[target])
			.map((target) => targetLabels[target])
			.join(" and ");
		log.success(
			`Installed "${entry.name}" (${targets}) into profile "${name}".`,
		);
		if (manifest.themes.length > 1)
			log.info(
				`Total themes tracked in profile: ${manifest.themes.length}`,
			);
	} finally {
		payload.cleanup();
	}
}

import { log } from "@clack/prompts";

import { resolveTargetProfile } from "../lib/profiles.js";
import { canPrompt, confirmDestructiveAction } from "../lib/prompts.js";
import { styleTargets, targetLabels } from "../lib/stylesheets.js";
import { applyThemePayload, inspectChromeDir } from "../theme-store.js";
import type { InstallCommandOptions } from "../types.js";
import { ensureManagedChrome } from "./manage.js";
import { collectThemeInput, resolveCommandTheme } from "./theme-input.js";

/** Installs a theme, overwriting the profile or appending to its chrome files. */
export async function installCommand(
	options: InstallCommandOptions = {},
): Promise<void> {
	const interactive = canPrompt(options.interactive);
	const input = await collectThemeInput(options, interactive);
	const { name, path } = await resolveTargetProfile(options.profileName);
	await ensureManagedChrome(path, name, interactive, options.force);
	const { state } = inspectChromeDir(path);
	const append = options.append === true;
	if (!append && state !== "empty") {
		await confirmDestructiveAction(
			`Overwrite all existing themes in profile "${name}"?`,
			interactive,
			options.force,
		);
	}

	const payload = await resolveCommandTheme(input, interactive);
	try {
		if (inspectChromeDir(path).state !== state) {
			throw new Error(
				"The profile changed during installation. Run install again.",
			);
		}

		const { entry, manifest } = applyThemePayload(
			path,
			payload,
			append ? "add" : "install",
		);
		for (const warning of payload.warnings) log.warn(warning);
		const targets = styleTargets
			.filter((target) => entry.targets[target])
			.map((target) => targetLabels[target])
			.join(" and ");
		log.success(
			`Installed "${entry.name}" (${targets}) into profile "${name}".`,
		);
		if (append)
			log.info(
				`Total themes tracked in profile: ${manifest.themes.length}`,
			);
	} finally {
		payload.cleanup();
	}
}

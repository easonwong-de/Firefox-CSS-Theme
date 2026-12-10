import { log } from "@clack/prompts";

import { resolveCommandTheme } from "../lib/input.js";
import {
	createPreviewProfile,
	preparePreviewProfileDir,
	runPreview,
} from "../lib/preview.js";
import { resolveTargetProfile } from "../lib/profiles.js";
import { applyThemePayload } from "../lib/store.js";
import type { PreviewCommandOptions } from "../types.js";

export { preparePreviewProfileDir } from "../lib/preview.js";

/**
 * Previews a theme source or, by default, copies the default Firefox profile's
 * setup into a temporary profile.
 */
export async function previewCommand(
	options: PreviewCommandOptions = {},
): Promise<void> {
	const hasThemeInput =
		options.source !== undefined || options.css !== undefined;
	const previewSetup = options.setup || !hasThemeInput;
	let label: string;
	let profileDir: string;
	if (previewSetup) {
		if (hasThemeInput) {
			throw new Error(
				"Choose either a profile setup or a theme source to preview.",
			);
		}
		const profile = await resolveTargetProfile(options.profileName);
		profileDir = preparePreviewProfileDir(profile.path);
		label = profile.name;
	} else {
		const payload = await resolveCommandTheme(options);
		label = "theme";
		try {
			profileDir = createPreviewProfile((dir) => {
				label = applyThemePayload(dir, payload, "install").entry.name;
				for (const warning of payload.warnings) log.warn(warning);
			});
		} finally {
			payload.cleanup();
		}
	}

	const controller = new AbortController();
	const stop = () => controller.abort();

	log.step(`Launching temporary Firefox preview for "${label}"...`);
	process.on("SIGINT", stop);
	process.on("SIGTERM", stop);

	try {
		await runPreview({
			profileDir,
			binaryPath: options.binaryPath,
			signal: controller.signal,
			onOpen: () => {
				log.info(
					`Previewing "${label}" in a temporary profile. Close Firefox or press Ctrl+C to quit.`,
				);
			},
			onClosing: () => log.step("Closing preview Firefox..."),
		});
	} finally {
		process.off("SIGINT", stop);
		process.off("SIGTERM", stop);
	}
}

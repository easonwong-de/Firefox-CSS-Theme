import { log, select } from "@clack/prompts";

import {
	createPreviewProfile,
	preparePreviewProfileDir,
	runPreview,
} from "../lib/preview.js";
import { resolveTargetProfile } from "../lib/profiles.js";
import { canPrompt, promptValue } from "../lib/prompts.js";
import { applyThemePayload } from "../theme-store.js";
import type { PreviewCommandOptions } from "../types.js";
import { collectThemeInput, resolveCommandTheme } from "./theme-input.js";

export { preparePreviewProfileDir } from "../lib/preview.js";

/**
 * Previews a theme source or copies the current setup into a temporary Firefox
 * profile.
 */
export async function previewCommand(
	options: PreviewCommandOptions = {},
): Promise<void> {
	const interactive = canPrompt(options.interactive);
	const hasThemeInput =
		options.source !== undefined || options.css !== undefined;
	const previewSetup =
		(options.profileName && !hasThemeInput) ||
		options.setup ||
		(interactive &&
			!hasThemeInput &&
			!options.profileName &&
			promptValue(
				await select({
					message: "Choose what to preview",
					options: [
						{
							value: "theme",
							label: "Theme in the current directory",
						},
						{ value: "setup", label: "Default profile setup" },
					],
				}),
			) === "setup");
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
		const input = await collectThemeInput(
			options.source === undefined && options.css === undefined
				? { ...options, source: "." }
				: options,
			interactive,
		);
		const payload = await resolveCommandTheme(input, interactive);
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
	const onData = (chunk: Buffer): void => {
		if (chunk.includes(0x03) || (chunk.length === 1 && chunk[0] === 0x1b))
			stop();
	};
	const previousRawMode = Boolean(process.stdin.isTTY && process.stdin.isRaw);
	let listening = false;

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
					`Previewing "${label}" in a temporary profile. Press Esc or Ctrl+C to quit.`,
				);
				if (process.stdin.isTTY) {
					process.stdin.setRawMode(true);
					process.stdin.resume();
					process.stdin.on("data", onData);
					listening = true;
				}
			},
			onClosing: () => log.step("Closing preview Firefox..."),
		});
	} finally {
		process.off("SIGINT", stop);
		process.off("SIGTERM", stop);
		if (listening) {
			process.stdin.off("data", onData);
			process.stdin.setRawMode(previousRawMode);
			process.stdin.pause();
		}
	}
}

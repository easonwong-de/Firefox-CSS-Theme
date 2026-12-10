import { resolveCommandTheme } from "../lib/input.js";
import { note, warn } from "../lib/output.js";
import {
	preparePreviewProfileDir,
	prepareThemePreviewDir,
	runPreview,
} from "../lib/preview.js";
import { resolveTargetProfile } from "../lib/profiles.js";
import type { PreviewCommandOptions } from "../types.js";

export { preparePreviewProfileDir } from "../lib/preview.js";

/**
 * Previews a theme source in a clean temporary profile, or appended to a
 * profile's setup when a profile is given. Without a theme source, previews the
 * profile's setup.
 */
export async function previewCommand(
	options: PreviewCommandOptions = {},
): Promise<void> {
	const hasThemeInput =
		options.source !== undefined || options.css !== undefined;
	let label: string;
	let profileDir: string;
	if (!hasThemeInput) {
		const profile = await resolveTargetProfile(options.profile);
		profileDir = preparePreviewProfileDir(profile.path, options.unmanaged);
		label = `"${profile.name}"`;
	} else {
		const profile =
			options.profile === undefined
				? undefined
				: await resolveTargetProfile(options.profile);
		const payload = await resolveCommandTheme(options);
		try {
			const prepared = prepareThemePreviewDir(
				payload,
				profile?.path,
				options.unmanaged,
			);
			profileDir = prepared.profileDir;
			label = profile
				? `"${prepared.name}" on "${profile.name}"`
				: `"${prepared.name}"`;
			for (const warning of payload.warnings) warn(warning);
		} finally {
			payload.cleanup();
		}
	}

	const controller = new AbortController();
	const stop = () => controller.abort();

	note(`Opening preview of ${label}…`);
	process.on("SIGINT", stop);
	process.on("SIGTERM", stop);

	try {
		await runPreview({
			profileDir,
			binaryPath: options.binaryPath,
			atbc: options.atbc,
			signal: controller.signal,
			onOpen: () => {
				note("Close Firefox or press Ctrl+C to quit.");
			},
			onClosing: () => note("Closing preview…"),
			onWarning: warn,
		});
	} finally {
		process.off("SIGINT", stop);
		process.off("SIGTERM", stop);
	}
}

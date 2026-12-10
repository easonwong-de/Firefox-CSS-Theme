import { rmSync } from "node:fs";

import { preparePreviewProfileDir, runPreview } from "../../lib/preview.js";
import type { Feedback } from "./feedback.js";

async function launchPreview(
	profileDir: string | (() => string),
	{
		setBusy,
		clearStatus,
		report,
		reportError,
		waitUntilRenderFlush,
	}: Feedback,
	done: string,
	action: string,
	atbc = false,
): Promise<void> {
	const controller = new AbortController();
	const controls = {
		cancel: () => {
			controller.abort();
			setBusy({ text: "Closing preview…", ...controls });
		},
		cancelLabel: "Stop preview",
	};
	const onClosing = () => setBusy({ text: "Closing preview…", ...controls });
	const warnings: string[] = [];
	let dir = typeof profileDir === "string" ? profileDir : undefined;
	let started = false;

	clearStatus();
	setBusy({ text: "Opening a temporary Firefox preview…", ...controls });
	try {
		await waitUntilRenderFlush();
		if (controller.signal.aborted) {
			report("Preview cancelled.");
			return;
		}
		dir = typeof profileDir === "function" ? profileDir() : profileDir;
		started = true;
		await runPreview({
			profileDir: dir,
			atbc,
			signal: controller.signal,
			onOpen: () =>
				setBusy({
					text: "Preview open in a separate Firefox window.",
					...controls,
				}),
			onClosing,
			onWarning: (message) => warnings.push(message),
		});
		report([done, ...warnings].join(" "));
	} catch (error) {
		reportError(action, error);
	} finally {
		if (dir && !started) rmSync(dir, { recursive: true, force: true });
		setBusy(null);
	}
}

export function startPreview(
	profilePath: string,
	feedback: Feedback,
	atbc = false,
): Promise<void> {
	return launchPreview(
		() => preparePreviewProfileDir(profilePath),
		feedback,
		"Preview closed.",
		"preview the Firefox setup",
		atbc,
	);
}

export function startPreviewDir(
	profileDir: string,
	feedback: Feedback,
	done = "Preview closed.",
	atbc = false,
): Promise<void> {
	return launchPreview(profileDir, feedback, done, "preview the theme", atbc);
}

import { rmSync } from "node:fs";

import { preparePreviewProfileDir } from "../../commands/preview.js";
import { firefoxManager } from "../../lib/firefox.js";
import type { Feedback } from "./feedback.js";

export function startPreview(
	profilePath: string,
	{
		setBusy,
		clearStatus,
		report,
		reportError,
		waitUntilRenderFlush,
	}: Feedback,
): void {
	const controller = new AbortController();
	const closeRequested = new Promise<void>((resolve) =>
		controller.signal.addEventListener("abort", () => resolve(), {
			once: true,
		}),
	);
	const stop = () => {
		controller.abort();
		setBusy({ text: "Closing preview…" });
	};
	const controls = { cancel: stop, cancelLabel: "Stop preview" };
	clearStatus();
	setBusy({ text: "Opening a temporary Firefox preview…", ...controls });

	const run = async () => {
		let dir: string | undefined;
		try {
			await waitUntilRenderFlush();
			if (controller.signal.aborted) {
				report("Preview cancelled.");
				return;
			}
			dir = preparePreviewProfileDir(profilePath);
			await firefoxManager.initialiseBrowser(
				undefined,
				undefined,
				false,
				false,
				dir,
			);
			if (!controller.signal.aborted) {
				setBusy({
					text: "Preview open in a separate Firefox window.",
					...controls,
				});
				await Promise.race([
					closeRequested,
					firefoxManager.waitForWindowClose(),
				]);
			}
			setBusy({ text: "Closing preview…" });
			report("Preview closed.");
		} catch (error) {
			reportError("open the Firefox preview", error);
		} finally {
			try {
				await firefoxManager.terminateBrowser();
				if (dir) rmSync(dir, { recursive: true, force: true });
			} catch (error) {
				reportError("finish closing the preview", error);
			}
			setBusy(null);
		}
	};
	void run();
}

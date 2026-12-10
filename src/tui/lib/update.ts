import { isUpdatable, updateTheme } from "../../lib/themes.js";
import type {
	InstalledThemeEntry,
	StyleTarget,
	ThemeMetaManifest,
} from "../../types.js";
import { errorMessage, type Feedback, type FocusEntry } from "./feedback.js";

export async function updateThemes({
	profilePath,
	manifest,
	theme,
	activeTab,
	feedback,
	refreshManifest,
	setManifest,
	focusEntry,
	showOverview,
}: {
	profilePath: string;
	manifest: ThemeMetaManifest;
	theme?: InstalledThemeEntry;
	activeTab: StyleTarget;
	feedback: Feedback;
	refreshManifest: () => void;
	setManifest: (manifest: ThemeMetaManifest) => void;
	focusEntry: FocusEntry;
	showOverview: () => void;
}): Promise<void> {
	const { setBusy, clearStatus, report, waitUntilRenderFlush } = feedback;
	const themes = theme
		? [theme].filter(isUpdatable)
		: manifest.themes.filter(isUpdatable);
	if (themes.length === 0) {
		report("No remote themes to update.");
		return;
	}
	let completed = 0;
	const controller = new AbortController();
	const progress = () => `${completed} of ${themes.length} updated.`;
	const cancel = () => {
		controller.abort();
		setBusy(null);
		report(`Update cancelled. ${progress()}`);
	};
	clearStatus();

	for (const item of themes) {
		setBusy({
			text: `Updating "${item.name}" (${completed + 1}/${themes.length})…`,
			cancel: cancel,
		});
		try {
			await waitUntilRenderFlush();
			if (controller.signal.aborted) return;
			const result = await updateTheme(
				profilePath,
				item,
				controller.signal,
			);
			if (!result) return;

			const { manifest: next, entry } = result;
			completed += 1;
			setManifest(next);
			if (theme && !entry.targets[activeTab]) {
				focusEntry(next, entry);
				showOverview();
			}
		} catch (error) {
			if (!controller.signal.aborted) {
				refreshManifest();
				feedback.setError(
					`Could not update "${item.name}". ${progress()} ${errorMessage(error)}`,
				);
				setBusy(null);
			}
			return;
		}
	}

	setBusy(null);
	report(
		theme ? `Updated "${theme.name}".` : `Update complete. ${progress()}`,
	);
}

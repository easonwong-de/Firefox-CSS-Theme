import { resolveRemoteUpdatePayload } from "../../theme-protocols.js";
import { replaceThemePayloadInPlace } from "../../theme-store.js";
import type {
	InstalledThemeEntry,
	StyleTarget,
	ThemeMetaManifest,
} from "../../types.js";
import { errorMessage, type Feedback, type FocusEntry } from "./feedback.js";

export function isUpdatable({ source }: InstalledThemeEntry): boolean {
	return source.type === "remote" && Boolean(source.repo);
}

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
	let cancelled = false;
	const progress = () => `${completed} of ${themes.length} updated.`;
	const cancel = () => {
		cancelled = true;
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
			if (cancelled) return;
			const target =
				!item.targets.chrome && item.targets.content
					? "content"
					: "chrome";
			const payload = await resolveRemoteUpdatePayload(
				item.source,
				target,
			);
			try {
				if (cancelled) return;
				const { manifest: next, entry } = replaceThemePayloadInPlace(
					profilePath,
					item.id,
					payload,
				);
				completed += 1;
				setManifest(next);
				if (theme && !entry.targets[activeTab]) {
					focusEntry(next, entry);
					showOverview();
				}
			} finally {
				payload.cleanup();
			}
		} catch (error) {
			if (!cancelled) {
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

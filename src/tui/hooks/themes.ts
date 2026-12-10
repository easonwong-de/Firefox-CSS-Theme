import { useState } from "react";

import { getThemesForTarget, readMetaManifest } from "../../lib/manifest.js";
import {
	moveTargetOrder,
	removeThemeTarget,
	renameTheme as renameStoredTheme,
	setTargetEnabled,
} from "../../lib/store.js";
import { targetLabels } from "../../lib/stylesheets.js";
import type {
	InstalledThemeEntry,
	ProfileInfo,
	StyleTarget,
	TargetBinding,
	ThemeMetaManifest,
	ThemeRemoval,
} from "../../types.js";
import type { Feedback } from "../lib/feedback.js";
import { updateThemes } from "../lib/update.js";
import type { OverviewFocus } from "../types.js";

export function useThemes(
	profile: ProfileInfo | null,
	feedback: Feedback,
	showOverview: () => void,
) {
	const { report, reportError } = feedback;
	const [manifest, setManifest] = useState<ThemeMetaManifest | null>(null);
	const [activeTab, setActiveTab] = useState<StyleTarget>("chrome");
	const [cursors, setCursors] = useState({ chrome: 0, content: 0 });
	const listCursor = cursors[activeTab];
	const [overviewFocus, setOverviewFocus] = useState<OverviewFocus>("themes");
	const [expandedThemeId, setExpandedThemeId] = useState<string>();
	const tabItems = manifest ? getThemesForTarget(manifest, activeTab) : [];
	const cursor = Math.min(listCursor, Math.max(0, tabItems.length - 1));

	function showThemes(next: ThemeMetaManifest): void {
		const hasChrome = next.themes.some((theme) => theme.targets.chrome);
		const hasContent = next.themes.some((theme) => theme.targets.content);
		const target = hasContent && !hasChrome ? "content" : "chrome";
		setManifest(next);
		setActiveTab(target);
		setOverviewFocus("themes");
		setExpandedThemeId(undefined);
		setCursors({ chrome: 0, content: 0 });
		showOverview();
	}

	function refreshManifest(): void {
		if (!profile) return;
		try {
			setManifest(readMetaManifest(profile.path));
		} catch {
			return;
		}
	}

	function mutateProfile(
		action: string,
		change: (profile: ProfileInfo) => void,
	): void {
		if (!profile) return;
		try {
			change(profile);
		} catch (error) {
			refreshManifest();
			reportError(action, error);
		}
	}

	function setListCursor(idx: number, target = activeTab): void {
		setCursors((current) => ({ ...current, [target]: idx }));
	}

	function focusEntry(
		next: ThemeMetaManifest,
		entry: InstalledThemeEntry,
	): void {
		const tab = entry.targets[activeTab]
			? activeTab
			: entry.targets.chrome
				? "chrome"
				: "content";
		setManifest(next);
		setActiveTab(tab);
		setListCursor(
			Math.max(
				0,
				getThemesForTarget(next, tab).findIndex(
					({ entry: item }) => item.id === entry.id,
				),
			),
			tab,
		);
	}

	function toggleTheme(
		entry: InstalledThemeEntry,
		binding: TargetBinding,
	): void {
		mutateProfile("change theme status", (profile) => {
			setManifest(
				setTargetEnabled(
					profile.path,
					entry.id,
					activeTab,
					!binding.enabled,
				),
			);
			report(
				`${binding.enabled ? "Disabled" : "Enabled"} "${entry.name}" in ${targetLabels[activeTab]}.`,
			);
		});
	}

	function moveTheme(
		item: { entry: InstalledThemeEntry; binding: TargetBinding },
		index: number,
		direction: "up" | "down",
	): void {
		mutateProfile("reorder the theme", (profile) => {
			const next = moveTargetOrder(
				profile.path,
				item.entry.id,
				activeTab,
				direction,
			);
			const nextIndex = index + (direction === "up" ? -1 : 1);
			setManifest(next);
			setListCursor(nextIndex);
			report(
				`Moved "${item.entry.name}" to position ${nextIndex + 1} of ${tabItems.length}.`,
			);
		});
	}

	function removeTheme(
		themeId: string,
		name: string,
		removal: ThemeRemoval,
	): void {
		mutateProfile("remove the theme", (profile) => {
			const { manifest: next, backupPath } = removeThemeTarget(
				profile.path,
				themeId,
				undefined,
				removal,
			);
			setManifest(next);
			setExpandedThemeId(undefined);
			setListCursor(Math.min(cursor, Math.max(0, tabItems.length - 2)));
			showOverview();
			report(
				removal === "delete"
					? `Permanently deleted files for "${name}".`
					: `Moved "${name}" to ${backupPath ?? "the backup folder"}.`,
			);
		});
	}

	function renameTheme(entry: InstalledThemeEntry, name: string): void {
		mutateProfile("rename the theme", (profile) => {
			setManifest(renameStoredTheme(profile.path, entry.id, name));
			showOverview();
			report(`Renamed "${entry.name}" to "${name.trim()}".`);
		});
	}

	function update(theme?: InstalledThemeEntry): void {
		if (!profile || !manifest) return;
		void updateThemes({
			profilePath: profile.path,
			manifest,
			theme,
			activeTab,
			feedback,
			refreshManifest,
			setManifest,
			focusEntry,
			showOverview,
		});
	}

	return {
		activeTab,
		tabItems,
		cursor,
		overviewFocus,
		expandedThemeId,
		setExpandedThemeId,
		showThemes,
		refreshManifest,
		mutateProfile,
		focusEntry,
		toggleTheme,
		moveTheme,
		removeTheme,
		renameTheme,
		update,
		selectTheme: (index: number) => {
			if (index !== cursor) setExpandedThemeId(undefined);
			setListCursor(index);
		},
		selectFocus: (focus: OverviewFocus) => {
			if (focus !== "themes") setExpandedThemeId(undefined);
			setOverviewFocus(focus);
		},
		selectTarget: (target: StyleTarget) => {
			if (target !== activeTab) {
				setExpandedThemeId(undefined);
				setActiveTab(target);
				feedback.clearStatus();
			}
		},
	};
}

export type ThemesWorkflow = ReturnType<typeof useThemes>;

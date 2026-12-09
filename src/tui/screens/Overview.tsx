import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { getThemesStorageDir } from "../../theme-store.js";
import type { ProfileInfo } from "../../types.js";
import { Workspace } from "../components/Workspace.js";
import type { ThemesWorkflow } from "../hooks/useThemes.js";
import type { Feedback } from "../lib/feedback.js";
import { back, help } from "../lib/keys.js";
import { startPreview } from "../lib/preview.js";
import { isUpdatable } from "../lib/update.js";
import { getThemeSourceUrl, openThemeSource } from "../lib/utils.js";
import type { KeyHintItem } from "../types.js";
import type { ProfileAction } from "./ProfileActions.js";
import { type ThemeAction, ThemeBrowser } from "./ThemeBrowser.js";
import type { ScreenFrame } from "./types.js";

export function OverviewScreen({
	frame,
	themes,
	profile,
	onInstall,
	onRemove,
	feedback,
}: {
	frame: ScreenFrame;
	themes: ThemesWorkflow;
	profile: ProfileInfo;
	onInstall: () => void;
	onRemove: (themeId: string) => void;
	feedback: Feedback;
}) {
	const { activeTab, tabItems, cursor, overviewFocus, expandedThemeId } =
		themes;
	const current = tabItems[cursor];
	const expanded = Boolean(current && current.entry.id === expandedThemeId);
	const profileActions: ProfileAction[] = [
		{
			id: "install",
			label: "Install a theme…",
			shortLabel: "Install",
			run: onInstall,
		},
		{
			id: "update",
			label: "Update all themes",
			shortLabel: "Update all",
			run: () => themes.update(),
		},
		{
			id: "preview",
			label: "Preview setup",
			shortLabel: "Preview",
			run: () => startPreview(profile.path, feedback),
		},
	];
	const themeActions: ThemeAction[] = [];
	let source: URL | undefined;
	if (current) {
		const { entry, binding } = current;
		source =
			getThemeSourceUrl(entry.source) ??
			pathToFileURL(
				entry.source.localPath ??
					join(
						getThemesStorageDir(profile.path),
						entry.id,
						binding.entryFile,
					),
			);
		const url = source;
		if (isUpdatable(entry))
			themeActions.push({
				key: "U",
				label: "Update",
				run: () => themes.update(entry),
			});
		themeActions.push(
			{
				key: binding.enabled ? "D" : "E",
				label: binding.enabled ? "Disable" : "Enable",
				shortLabel: binding.enabled ? "Off" : "On",
				run: () => themes.toggleTheme(entry, binding),
			},
			{ key: "R", label: "Remove…", run: () => onRemove(entry.id) },
			{
				key: "O",
				label: "Open source",
				shortLabel: "",
				run: () =>
					void openThemeSource(url).catch((error: unknown) =>
						feedback.reportError("open the source", error),
					),
			},
		);
	}

	const navigation: KeyHintItem[] = expanded
		? []
		: [
				back,
				{ key: ["↑", "↓"], label: "Move" },
				...(overviewFocus !== "themes"
					? [{ key: "Enter", label: "Run" }]
					: []),
				help,
			];
	const footerRows =
		Number(Boolean(frame.notice)) +
		Number(frame.busy ? Boolean(frame.busy.cancel) : navigation.length > 0);

	return (
		<Workspace {...frame} navigation={navigation}>
			<ThemeBrowser
				columns={frame.columns}
				rows={frame.rows}
				target={activeTab}
				themes={tabItems}
				cursor={cursor}
				focus={overviewFocus}
				active={frame.active}
				expanded={expanded}
				source={
					source?.protocol === "file:"
						? fileURLToPath(source)
						: source?.href
				}
				footerRows={footerRows}
				profileActions={profileActions}
				themeActions={themeActions}
				onCursor={themes.selectTheme}
				onFocus={themes.selectFocus}
				onTarget={themes.selectTarget}
				onDetails={() =>
					themes.setExpandedThemeId(
						expanded ? undefined : current?.entry.id,
					)
				}
				onMove={(direction) => {
					if (current) themes.moveTheme(current, cursor, direction);
				}}
			/>
		</Workspace>
	);
}

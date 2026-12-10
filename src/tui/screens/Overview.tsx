import { isRenamable } from "../../lib/store.js";
import {
	describeTheme,
	getThemeSource,
	isUpdatable,
	openThemeSource,
} from "../../lib/themes.js";
import type { ProfileInfo } from "../../types.js";
import { hintRows } from "../components/Hint.js";
import { Workspace } from "../components/Workspace.js";
import type { ThemesWorkflow } from "../hooks/themes.js";
import type { Feedback } from "../lib/feedback.js";
import { back, help } from "../lib/keys.js";
import { workspaceInset } from "../lib/layout.js";
import { startPreview } from "../lib/preview.js";
import type { KeyHintItem, ScreenFrame } from "../types.js";
import type { ProfileAction } from "./Actions.js";
import { type ThemeAction, ThemeBrowser } from "./Browser.js";

export function OverviewScreen({
	frame,
	themes,
	profile,
	onInstall,
	onPreviewTheme,
	onRemove,
	onRename,
	feedback,
}: {
	frame: ScreenFrame;
	themes: ThemesWorkflow;
	profile: ProfileInfo;
	onInstall: () => void;
	onPreviewTheme: () => void;
	onRemove: (themeId: string) => void;
	onRename: (themeId: string) => void;
	feedback: Feedback;
}) {
	const { activeTab, tabItems, cursor, overviewFocus, expandedThemeId } =
		themes;
	const current = tabItems[cursor];
	const expanded = Boolean(current && current.entry.id === expandedThemeId);
	const profileActions: ProfileAction[] = [
		{ id: "install", label: "Install a theme…", run: onInstall },
		{ id: "preview-theme", label: "Preview a theme…", run: onPreviewTheme },
		{
			id: "update",
			label: "Update all remote themes",
			run: () => themes.update(),
		},
		{
			id: "preview",
			label: "Preview profile setup",
			run: () => void startPreview(profile.path, feedback),
		},
	];
	const themeActions: ThemeAction[] = [];
	if (current) {
		const { entry, binding } = current;
		const url = getThemeSource(profile.path, current);
		themeActions.push(
			{
				key: binding.enabled ? "D" : "E",
				label: binding.enabled ? "Disable" : "Enable",
				run: () => themes.toggleTheme(entry, binding),
			},
			{ key: "R", label: "Remove…", run: () => onRemove(entry.id) },
			{
				key: "O",
				label: "Open",
				run: () =>
					void openThemeSource(url).catch((error: unknown) =>
						feedback.reportError("open the source", error),
					),
			},
		);
		if (isUpdatable(entry))
			themeActions.push({
				key: "U",
				label: "Update",
				conditional: true,
				run: () => themes.update(entry),
			});
		if (isRenamable(entry))
			themeActions.push({
				key: "N",
				label: "Rename…",
				conditional: true,
				run: () => onRename(entry.id),
			});
	}

	const navigation: KeyHintItem[] = expanded
		? []
		: [
				back,
				{ key: ["↑", "↓"], label: "Move" },
				help,
				...(overviewFocus !== "themes"
					? [{ key: "Enter", label: "Run" }]
					: []),
			];
	const footerWidth = Math.max(
		1,
		frame.columns - workspaceInset(frame.columns) * 2,
	);
	const footerRows =
		Number(Boolean(frame.notice)) +
		(frame.busy
			? Number(Boolean(frame.busy.cancel))
			: hintRows({ items: navigation, width: footerWidth }));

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
				details={
					expanded && current
						? describeTheme(profile.path, current)
						: []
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

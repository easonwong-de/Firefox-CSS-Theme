import { Box, useInput } from "ink";
import { useState } from "react";
import stringWidth from "string-width";

import type { ThemeRow } from "../../lib/themes.js";
import type { StyleTarget } from "../../types.js";
import { hintRows } from "../components/Hint.js";
import {
	framePadding,
	visibleRange,
	workspaceInset,
	wrappedRows,
} from "../lib/layout.js";
import type { KeyHintItem, OverviewFocus } from "../types.js";
import { type ProfileAction, ProfileActions } from "./Actions.js";
import { ThemePanel } from "./Panel.js";

export interface ThemeAction {
	key: string;
	label: string;
	conditional?: boolean;
	run: () => void;
}

export function ThemeBrowser({
	columns,
	rows,
	target,
	themes,
	cursor,
	focus,
	active,
	expanded,
	details,
	footerRows,
	profileActions,
	themeActions,
	onCursor,
	onFocus,
	onTarget,
	onDetails,
	onMove,
}: {
	columns: number;
	rows: number;
	target: StyleTarget;
	themes: ThemeRow[];
	cursor: number;
	focus: OverviewFocus;
	active: boolean;
	expanded: boolean;
	details: [string, string][];
	footerRows: number;
	profileActions: ProfileAction[];
	themeActions: ThemeAction[];
	onCursor: (idx: number) => void;
	onFocus: (focus: OverviewFocus) => void;
	onTarget: (target: StyleTarget) => void;
	onDetails: () => void;
	onMove: (direction: "up" | "down") => void;
}) {
	const [detailOffset, setDetailOffset] = useState(0);
	const actionIndex = profileActions.findIndex(({ id }) => id === focus);
	const focusedAction = profileActions[actionIndex];
	const selected = themes[cursor];
	const width = Math.min(92, columns - workspaceInset(columns) * 2);
	const paddingY = rows >= 20 ? 1 : 0;
	const contentWidth = width - 6;
	const hints: KeyHintItem[] = [];
	if (selected && !focusedAction && active && expanded) {
		hints.push({ key: "Any", label: "Close details" });
	} else if (selected && !focusedAction && active) {
		hints.push({ key: "Enter", label: "Show details" });
		const hint = ({ key, label }: ThemeAction) => ({ key, label });
		hints.push(
			...themeActions.filter(({ conditional }) => !conditional).map(hint),
		);
		if (themes.length > 1)
			hints.push({ key: ["K", "J"], label: "Move up/down" });
		hints.push(
			...themeActions.filter(({ conditional }) => conditional).map(hint),
		);
	}
	const hasHints = hints.length > 0;
	const hintLines = hintRows({
		items: hints,
		width: contentWidth,
		spacing: " ",
	});

	const headerRows = 2 + framePadding(rows);
	const footerRuleRows = 1 + framePadding(rows);
	const profileSpacing = rows >= 17 ? 1 : 0;
	const compactActions = rows < 14 || (rows === 14 && footerRows > 1);
	const profileRows =
		(compactActions
			? wrappedRows(
					profileActions.map(({ label }) => stringWidth(label) + 2),
					width - 2,
					2,
				)
			: profileActions.length) + profileSpacing;
	const panelRows = 3 + paddingY * 2 + hintLines;
	const available = Math.max(
		1,
		rows -
			1 -
			headerRows -
			footerRows -
			footerRuleRows -
			profileRows -
			panelRows,
	);
	const spareRows = available - Math.max(1, themes.length) - details.length;
	const headingSpacing = Number(rows >= 20 && spareRows > 0);
	const remainingSpacing = spareRows - headingSpacing;
	const detailSpacing = Number(
		rows >= 20 && expanded && remainingSpacing >= 2,
	);
	const shortcutSpacing = Number(
		rows >= 20 && hasHints && remainingSpacing > detailSpacing * 2,
	);
	const detailRows = Math.min(
		details.length,
		available - 1 - detailSpacing * 2,
	);
	const offset = Math.min(
		detailOffset,
		Math.max(0, details.length - detailRows),
	);
	const [first, end] = visibleRange(
		themes.length,
		cursor,
		available - detailRows,
	);

	function selectTheme(index: number): void {
		setDetailOffset(0);
		onCursor(index);
	}

	useInput(
		(input, key) => {
			if (expanded && !key.pageUp && !key.pageDown) return;
			if (key.leftArrow || key.rightArrow) {
				setDetailOffset(0);
				onFocus("themes");
				onTarget(key.leftArrow ? "chrome" : "content");
			} else if (!key.ctrl && (key.upArrow || key.downArrow)) {
				const down = key.downArrow;
				if (focusedAction) {
					const next = actionIndex + (down ? 1 : -1);
					if (next < 0) onFocus("themes");
					else if (profileActions[next])
						onFocus(profileActions[next].id);
				} else if (down && cursor >= themes.length - 1) {
					if (profileActions[0]) onFocus(profileActions[0].id);
				} else if (selected) {
					selectTheme(Math.max(0, cursor + (down ? 1 : -1)));
				}
			} else if (key.return) {
				if (focusedAction) focusedAction.run();
				else if (selected) {
					setDetailOffset(0);
					onDetails();
				}
			} else if (!focusedAction && (key.pageUp || key.pageDown)) {
				const step = key.pageDown ? 1 : -1;
				if (detailRows && details.length > detailRows) {
					setDetailOffset(
						Math.max(
							0,
							Math.min(
								details.length - detailRows,
								offset + step,
							),
						),
					);
				} else if (expanded) onDetails();
				else if (selected)
					selectTheme(
						Math.max(
							0,
							Math.min(
								themes.length - 1,
								cursor + step * available,
							),
						),
					);
			} else if (!focusedAction && selected && (key.home || key.end)) {
				selectTheme(key.end ? themes.length - 1 : 0);
			} else if (!focusedAction && !key.ctrl && !key.meta) {
				const shortcut = input.toLowerCase();
				if (selected && shortcut === "k" && cursor > 0) onMove("up");
				else if (
					selected &&
					shortcut === "j" &&
					cursor + 1 < themes.length
				)
					onMove("down");
				else
					themeActions
						.find(({ key }) => key.toLowerCase() === shortcut)
						?.run();
			}
		},
		{ isActive: active },
	);

	return (
		<Box flexDirection="column" flexShrink={0}>
			<ThemePanel
				target={target}
				visibleThemes={themes.slice(first, end)}
				highlightedIndex={focusedAction ? -1 : cursor - first}
				expanded={expanded}
				hints={hints}
				details={details}
				detailRows={detailRows}
				offset={offset}
				width={width}
				contentWidth={contentWidth}
				paddingY={paddingY}
				headingSpacing={headingSpacing}
				detailSpacing={detailSpacing}
				shortcutSpacing={shortcutSpacing}
			/>
			<ProfileActions
				profileActions={profileActions}
				focus={focus}
				compactActions={compactActions}
				profileSpacing={profileSpacing}
			/>
		</Box>
	);
}

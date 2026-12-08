import { Box, Text, useInput } from "ink";
import type React from "react";

import type {
	InstalledThemeEntry,
	StyleTarget,
	TargetBinding,
} from "../../types.js";
import { KeyHints } from "../components/KeyHints.js";
import type { KeyHintItem } from "../types.js";

/** Renders the tabbed userChrome / userContent theme list view. */
export function ThemeListView({
	activeTab,
	tabItems,
	cursor,
	blocked,
	cancelLabel,
	onCursorChange,
	onSwitchTab,
	onToggle,
	onMove,
	onDetail,
	onInstall,
	onAdd,
	onPreview,
	onUpdateAll,
	onBack,
	onQuit,
}: {
	activeTab: StyleTarget;
	tabItems: Array<{ entry: InstalledThemeEntry; binding: TargetBinding }>;
	cursor: number;
	blocked: boolean;
	cancelLabel: string;
	onCursorChange: (next: number) => void;
	onSwitchTab: () => void;
	onToggle: (entry: InstalledThemeEntry, binding: TargetBinding) => void;
	onMove: (entryId: string, direction: "up" | "down") => void;
	onDetail: (entryId: string) => void;
	onInstall: () => void;
	onAdd: () => void;
	onPreview: () => void;
	onUpdateAll: () => void;
	onBack: () => void;
	onQuit: () => void;
}): React.JSX.Element {
	useInput(
		(input, key) => {
			if (key.escape) {
				onBack();
			} else if (input === "q") {
				onQuit();
			} else if (key.leftArrow || key.rightArrow) {
				onSwitchTab();
			} else if (input === "i") {
				onInstall();
			} else if (input === "a") {
				onAdd();
			} else if (input === "p") {
				onPreview();
			} else if (input === "u") {
				onUpdateAll();
			} else if (tabItems.length > 0) {
				const current = tabItems[cursor];
				if (!current) return;
				if (input === "[" && cursor > 0) {
					onMove(current.entry.id, "up");
				} else if (input === "]" && cursor < tabItems.length - 1) {
					onMove(current.entry.id, "down");
				} else if (key.upArrow || input === "k") {
					onCursorChange(
						cursor > 0 ? cursor - 1 : tabItems.length - 1,
					);
				} else if (key.downArrow || input === "j") {
					onCursorChange(
						cursor < tabItems.length - 1 ? cursor + 1 : 0,
					);
				} else if (input === " ") {
					onToggle(current.entry, current.binding);
				} else if (key.return) {
					onDetail(current.entry.id);
				}
			}
		},
		{ isActive: !blocked },
	);

	const canMoveUp = tabItems.length > 1 && cursor > 0;
	const canMoveDown = tabItems.length > 1 && cursor < tabItems.length - 1;
	const navRow: KeyHintItem[] = [
		{ key: "↑/↓", label: "Navigate" },
		{ key: "←/→", label: "Switch tab" },
	];
	if (tabItems.length > 0) {
		navRow.push(
			{ key: "Enter", label: "Details" },
			{ key: "Space", label: "Toggle" },
		);
	}
	if (canMoveUp) navRow.push({ key: "[", label: "Move up" });
	if (canMoveDown) navRow.push({ key: "]", label: "Move down" });

	const tabPill = (tab: StyleTarget, label: string): React.JSX.Element => (
		<Text
			bold={activeTab === tab}
			color={activeTab === tab ? "black" : "gray"}
			backgroundColor={activeTab === tab ? "cyan" : undefined}
		>
			{` ${label} `}
		</Text>
	);

	return (
		<Box flexDirection="column">
			<Box marginBottom={1} gap={2}>
				{tabPill("chrome", "userChrome")}
				{tabPill("content", "userContent")}
			</Box>

			{tabItems.length === 0 ? (
				<Box>
					<Text dimColor>No themes</Text>
				</Box>
			) : (
				<Box flexDirection="column">
					{tabItems.map(({ entry, binding }, idx) => {
						const selected = idx === cursor;
						const disabled = !binding.enabled;
						return (
							<Text
								key={`${entry.id}-${activeTab}`}
								dimColor={disabled}
								color={selected ? "cyan" : undefined}
							>
								{selected ? "> " : "  "}
								{entry.name}{" "}
								<Text dimColor>({entry.source.type})</Text>
								{disabled ? (
									<Text color="yellow"> [disabled]</Text>
								) : null}
							</Text>
						);
					})}
				</Box>
			)}

			<KeyHints
				blocked={blocked}
				cancelLabel={cancelLabel}
				rows={[
					navRow,
					[
						{ key: "i", label: "Install a theme" },
						{ key: "a", label: "Apply a patch" },
						{ key: "p", label: "Preview" },
						{ key: "u", label: "Update all themes" },
						{ key: "Esc", label: "Back" },
						{ key: "q", label: "Quit" },
					],
				]}
			/>
		</Box>
	);
}

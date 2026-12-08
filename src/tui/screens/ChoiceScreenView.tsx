import { Box, Text, useInput } from "ink";
import type React from "react";

import { KeyHints } from "../components/KeyHints.js";
import { SelectList } from "../components/SelectList.js";
import type { KeyHintItem } from "../types.js";

/** Renders a simple confirmation or choice prompt screen. */
export function ChoiceScreenView({
	title,
	titleColor,
	options,
	cursor,
	blocked = false,
	showQuit = false,
	onCursorChange,
	onConfirm,
	onBack,
	onQuit,
}: {
	title: string;
	titleColor?: "red" | "yellow";
	options: string[];
	cursor: number;
	blocked?: boolean;
	showQuit?: boolean;
	onCursorChange: (next: number) => void;
	onConfirm: (index: number) => void;
	onBack: () => void;
	onQuit?: () => void;
}): React.JSX.Element {
	useInput(
		(input, key) => {
			if (key.escape) {
				onBack();
			} else if (showQuit && input === "q" && onQuit) {
				onQuit();
			} else if (key.upArrow || key.leftArrow || input === "k") {
				onCursorChange(cursor > 0 ? cursor - 1 : options.length - 1);
			} else if (
				key.downArrow ||
				key.rightArrow ||
				key.tab ||
				input === "j"
			) {
				onCursorChange(cursor < options.length - 1 ? cursor + 1 : 0);
			} else if (key.return) {
				onConfirm(cursor);
			}
		},
		{ isActive: !blocked },
	);

	const hints: KeyHintItem[] = [
		{ key: "↑/↓", label: "Move" },
		{ key: "Enter", label: "Confirm" },
		{ key: "Esc", label: "Back" },
	];
	if (showQuit) hints.push({ key: "q", label: "Quit" });

	return (
		<Box flexDirection="column">
			<Text color={titleColor} bold={!titleColor}>
				{title}
			</Text>
			<SelectList items={options} cursor={cursor} />
			<KeyHints rows={[hints]} blocked={blocked} />
		</Box>
	);
}

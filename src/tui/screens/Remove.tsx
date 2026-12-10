import { Box, Text } from "ink";
import { useState } from "react";

import { describeTheme, type ThemeRow } from "../../lib/themes.js";
import type { ThemeRemoval } from "../../types.js";
import { Choice } from "../components/Choice.js";
import { Workspace } from "../components/Workspace.js";
import { back, choose, select } from "../lib/keys.js";
import { terminalText } from "../lib/layout.js";
import type { ScreenFrame } from "../types.js";

const options = [
	{ label: "Move to backup folder", value: "backup" },
	{ label: "Permanently delete files", value: "delete" },
	{ label: "Cancel", value: "cancel" },
] as const;

export function RemoveThemeScreen({
	frame,
	item,
	profilePath,
	onRemove,
	onCancel,
}: {
	frame: ScreenFrame;
	item: ThemeRow;
	profilePath: string;
	onRemove: (removal: ThemeRemoval) => void;
	onCancel: () => void;
}) {
	const { entry } = item;
	const [cursor, setCursor] = useState(options.length - 1);
	return (
		<Workspace
			{...frame}
			location={`Remove ${entry.name}?`}
			locationGap={0}
			navigation={[back, choose, select]}
		>
			<Box flexDirection="column" flexShrink={0} marginTop={1}>
				{describeTheme(profilePath, item)
					.slice(0, Math.max(1, frame.rows - 10))
					.map(([label, value]) => (
						<Text key={label} wrap="truncate-end">
							<Text dimColor>{label}: </Text>
							{terminalText(value)}
						</Text>
					))}
			</Box>
			<Choice
				rounds={[
					{
						title: "",
						items: options.map(({ label }) => label),
						cursor,
					},
				]}
				onCursor={setCursor}
				onChoose={(index) => {
					const { value } = options[index];
					if (value === "cancel") onCancel();
					else onRemove(value);
				}}
				active={frame.active}
			/>
		</Workspace>
	);
}

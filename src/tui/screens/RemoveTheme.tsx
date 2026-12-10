import { Box, Text } from "ink";

import { describeTheme, type ThemeRow } from "../../lib/theme-details.js";
import { Choice } from "../components/Choice.js";
import { Workspace } from "../components/Workspace.js";
import { back, choose, select } from "../lib/keys.js";
import { terminalText } from "../lib/layout.js";
import type { ScreenFrame } from "../types.js";

export function RemoveThemeScreen({
	frame,
	item,
	profilePath,
	cursor,
	onCursor,
	onRemove,
	onCancel,
}: {
	frame: ScreenFrame;
	item: ThemeRow;
	profilePath: string;
	cursor: number;
	onCursor: (cursor: number) => void;
	onRemove: () => void;
	onCancel: () => void;
}) {
	const { entry } = item;
	return (
		<Workspace
			{...frame}
			location={`Remove ${entry.name}?`}
			locationGap={0}
			navigation={[back, choose, select]}
		>
			<Box flexDirection="column" flexShrink={0} marginTop={1}>
				{describeTheme(profilePath, item)
					.slice(0, Math.max(1, frame.rows - 9))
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
						items: ["Move to backup folder", "Cancel"],
						cursor,
					},
				]}
				onCursor={onCursor}
				onChoose={(index) => (index === 0 ? onRemove() : onCancel())}
				active={frame.active}
			/>
		</Workspace>
	);
}

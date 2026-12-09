import { join } from "node:path";

import { Box, Text } from "ink";

import { getThemesStorageDir } from "../../theme-store.js";
import type { StyleTarget } from "../../types.js";
import { Choice } from "../components/Choice.js";
import { Workspace } from "../components/Workspace.js";
import { back, choose, select } from "../lib/keys.js";
import { terminalText } from "../lib/layout.js";
import { describeTheme, type ThemeRow } from "../lib/themeInfo.js";
import { getThemeSourceUrl, targetLabels } from "../lib/utils.js";
import type { ScreenFrame } from "./types.js";

export function RemoveThemeScreen({
	frame,
	item,
	profilePath,
	target,
	cursor,
	onCursor,
	onRemove,
	onCancel,
}: {
	frame: ScreenFrame;
	item: ThemeRow;
	profilePath?: string;
	target: StyleTarget;
	cursor: number;
	onCursor: (cursor: number) => void;
	onRemove: () => void;
	onCancel: () => void;
}) {
	const { entry, binding } = item;
	const source =
		getThemeSourceUrl(entry.source)?.href ??
		entry.source.localPath ??
		(profilePath
			? join(
					getThemesStorageDir(profilePath),
					entry.id,
					binding.entryFile,
				)
			: binding.entryFile);
	return (
		<Workspace
			{...frame}
			location={`Remove ${entry.name}?`}
			navigation={[back, choose, select]}
		>
			<Box
				flexDirection="column"
				flexShrink={0}
				marginBottom={frame.rows >= 18 ? 1 : 0}
			>
				{describeTheme(item, source).map(([label, value]) => (
					<Text key={label} wrap="truncate-end">
						<Text dimColor>{label}: </Text>
						{terminalText(value)}
					</Text>
				))}
				{entry.targets.chrome &&
					entry.targets.content &&
					frame.rows >= 14 && (
						<Text dimColor wrap="truncate-end">
							Removes the theme from {targetLabels[target]}.
						</Text>
					)}
			</Box>
			<Choice
				options={["Remove theme", "Cancel"]}
				cursor={cursor}
				onCursor={onCursor}
				onChoose={(index) => (index === 0 ? onRemove() : onCancel())}
				active={frame.active}
			/>
		</Workspace>
	);
}

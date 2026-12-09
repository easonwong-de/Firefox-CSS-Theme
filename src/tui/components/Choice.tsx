import { Box, Text } from "ink";

import { Menu } from "./Menu.js";

export function Choice({
	options,
	description,
	subject,
	cursor,
	onCursor,
	onChoose,
	active,
}: {
	options: string[];
	description?: string;
	subject?: string;
	cursor: number;
	onCursor: (idx: number) => void;
	onChoose: (idx: number) => void;
	active: boolean;
}) {
	return (
		<>
			{description && (
				<Box flexShrink={0}>
					<Text>{description}</Text>
				</Box>
			)}
			{subject && (
				<Box flexShrink={0}>
					<Text dimColor wrap="truncate-end">
						{subject}
					</Text>
				</Box>
			)}
			<Menu
				items={options.map((label) => ({ id: label, label }))}
				cursor={cursor}
				onCursor={onCursor}
				onChoose={onChoose}
				active={active}
			/>
		</>
	);
}

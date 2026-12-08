import { Box, Text } from "ink";
import type React from "react";

/** Renders a simple selectable vertical option list. */
export function SelectList({
	items,
	cursor,
}: {
	items: string[];
	cursor: number;
}): React.JSX.Element {
	return (
		<Box flexDirection="column" marginTop={1}>
			{items.map((label, idx) => {
				const selected = idx === cursor;
				return (
					<Text key={label} color={selected ? "cyan" : undefined}>
						{selected ? "> " : "  "}
						{label}
					</Text>
				);
			})}
		</Box>
	);
}

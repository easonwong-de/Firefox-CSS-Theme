import { Box, Text, useInput } from "ink";
import type React from "react";

/** Multi-line CSS editor for inline theme snippets. */
export function CssTextArea({
	value,
	onChange,
	onClose,
	isActive,
}: {
	value: string;
	onChange: (next: string) => void;
	onClose: () => void;
	isActive: boolean;
}): React.JSX.Element {
	useInput(
		(input, key) => {
			if (key.escape) {
				onClose();
			} else if (key.return) {
				onChange(`${value}\n`);
			} else if (key.backspace || key.delete) {
				onChange(value.slice(0, -1));
			} else if (key.ctrl && input === "u") {
				onChange("");
			} else if (!key.ctrl && !key.meta && input.length > 0) {
				onChange(value + input);
			}
		},
		{ isActive: isActive },
	);

	const lines = value.length === 0 ? [""] : value.split(/\r?\n/);
	const gutterWidth = Math.max(2, String(lines.length).length);

	return (
		<Box flexDirection="column">
			{lines.map((line, idx) => (
				<Text key={idx}>
					<Text color="gray">
						{String(idx + 1).padStart(gutterWidth, " ")}{" "}
					</Text>
					{line.length === 0 && idx === 0 && lines.length === 1 ? (
						<Text dimColor>/* write CSS here */</Text>
					) : (
						<Text>{line}</Text>
					)}
				</Text>
			))}
		</Box>
	);
}

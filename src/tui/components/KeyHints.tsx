import { Box, Text } from "ink";
import type React from "react";

import type { KeyHintItem } from "../types.js";

/**
 * Renders bottom keyboard shortcut hints, dimming unavailable ones when
 * blocked.
 */
export function KeyHints({
	rows,
	blocked = false,
	cancelLabel = "Cancel",
}: {
	rows: KeyHintItem[][];
	blocked?: boolean;
	cancelLabel?: string;
}): React.JSX.Element {
	return (
		<Box marginTop={2} flexDirection="column">
			{rows.map((row, rowIdx) => (
				<Box key={rowIdx} columnGap={2} rowGap={0} flexWrap="wrap">
					{row.map((item) => {
						const isAllowed =
							item.key === "Esc" ||
							item.key === "q" ||
							item.key === "Esc/q";
						const isDisabled = blocked && !isAllowed;
						const label =
							blocked && item.key === "Esc"
								? cancelLabel
								: item.label;
						return isDisabled ? (
							<Text key={`${item.key}-${item.label}`} dimColor>
								{item.key} {label}
							</Text>
						) : (
							<Text key={`${item.key}-${item.label}`}>
								<Text color="cyan">{item.key}</Text>{" "}
								<Text dimColor>{label}</Text>
							</Text>
						);
					})}
				</Box>
			))}
		</Box>
	);
}

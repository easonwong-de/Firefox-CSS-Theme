import { Box, Text } from "ink";
import stringWidth from "string-width";

import { palette, wrappedRows } from "../lib/layout.js";
import type { KeyHintItem } from "../types.js";

interface HintCell {
	keys: string;
	label: string;
}

function hintKeys(key: KeyHintItem["key"]): string {
	const parts = typeof key === "string" ? [key] : key;
	return `[${parts.map((part) => (part === "Backspace" ? "⌫" : part)).join("/")}]`;
}

function cellWidth({ keys, label }: HintCell): number {
	return stringWidth(keys) + (label ? stringWidth(label) + 1 : 0);
}

function defaultSpacing(width: number): string {
	return width < 45 ? " " : "  ";
}

/**
 * Picks the hints to show. Optional hints are dropped only when the rest would
 * otherwise wrap.
 */
function hintCells(
	items: KeyHintItem[],
	actions: KeyHintItem[],
	width: number,
	spacing: string,
): HintCell[] {
	const variants = [false, true].map((omitOptional) =>
		[...items, ...actions].flatMap(({ key, label, optional }) =>
			optional && omitOptional ? [] : [{ keys: hintKeys(key), label }],
		),
	);
	return (
		variants.find(
			(cells) =>
				wrappedRows(cells.map(cellWidth), width, spacing.length) <= 1,
		) ?? variants[1]
	);
}

/** Counts the lines a hint line takes at the given width. */
export function hintRows({
	items,
	actions = [],
	width,
	spacing = defaultSpacing(width),
}: {
	items: KeyHintItem[];
	actions?: KeyHintItem[];
	width: number;
	spacing?: string;
}): number {
	const cells = hintCells(items, actions, width, spacing);
	return wrappedRows(cells.map(cellWidth), width, spacing.length);
}

/** Shows hints with full labels, flowing onto new lines as needed. */
export function HintLine({
	items,
	actions = [],
	width,
	spacing = defaultSpacing(width),
}: {
	items: KeyHintItem[];
	actions?: KeyHintItem[];
	width: number;
	spacing?: string;
}) {
	const cells = hintCells(items, actions, width, spacing);
	return (
		<Box
			width={width}
			flexDirection="row"
			flexWrap="wrap"
			columnGap={spacing.length}
		>
			{cells.map(({ keys, label }) => (
				<Text key={keys} wrap="truncate-end">
					<Text color={palette.accent}>{keys}</Text>
					{label && ` ${label}`}
				</Text>
			))}
		</Box>
	);
}

import { Text } from "ink";
import stringWidth from "string-width";

import { palette } from "../lib/layout.js";
import type { KeyHintItem } from "../types.js";

export function HintLine({
	items,
	actions = [],
	width,
	spacing = width < 45 ? " " : "  ",
}: {
	items: KeyHintItem[];
	actions?: KeyHintItem[];
	width: number;
	spacing?: string;
}) {
	const hints = [...items, ...actions];
	const actionStart = items.length;
	const variants = [
		{ compact: false, omitOptional: false },
		{ compact: false, omitOptional: true },
		{ compact: true, omitOptional: false },
		{ compact: true, omitOptional: true },
	].map(({ compact, omitOptional }) =>
		hints.flatMap(({ key, label, shortLabel, optional }, index) => {
			if (optional && omitOptional) return [];
			const parts = typeof key === "string" ? [key] : key;
			const keys = `[${parts.map((part) => (part === "Backspace" ? "⌫" : part)).join("/")}]`;
			return [
				{
					keys: keys,
					label: compact ? (shortLabel ?? label) : label,
					action: index >= actionStart,
				},
			];
		}),
	);
	const total = (line: (typeof variants)[number]) =>
		line.reduce(
			(cells, item, index) =>
				cells +
				stringWidth(item.keys) +
				(item.label ? stringWidth(item.label) + 1 : 0) +
				(index
					? spacing.length +
						Number(item.action !== line[index - 1].action)
					: 0),
			0,
		);
	const line =
		variants.find((variant) => total(variant) <= width) ?? variants.at(-1)!;
	return (
		<Text wrap="truncate-end">
			{line.map(({ keys, label, action }, index) => (
				<Text key={keys}>
					{index
						? spacing +
							(action !== line[index - 1].action ? " " : "")
						: ""}
					<Text color={palette.accent}>{keys}</Text>
					{label && ` ${label}`}
				</Text>
			))}
		</Text>
	);
}

import {
	Box,
	type DOMElement,
	Text,
	useBoxMetrics,
	useInput,
	useWindowSize,
} from "ink";
import { useRef } from "react";

import { palette, terminalText } from "../lib/layout.js";

export interface MenuItem {
	id: string;
	label: string;
	description?: string;
}

export function visibleRange(
	count: number,
	cursor: number,
	capacity: number,
): [number, number] {
	const size = Math.max(1, capacity);
	const start = Math.max(
		0,
		Math.min(cursor - Math.floor(size / 2), count - size),
	);
	return [start, Math.min(count, start + size)];
}

export function Menu({
	items,
	cursor,
	onCursor,
	onChoose,
	active,
	focused = true,
}: {
	items: MenuItem[];
	cursor: number;
	onCursor: (idx: number) => void;
	onChoose: (idx: number) => void;
	active: boolean;
	focused?: boolean;
}) {
	const ref = useRef<DOMElement>(null);
	const { height } = useBoxMetrics(ref);
	const { rows } = useWindowSize();
	const capacity = Math.min(items.length, Math.max(1, rows - 9));
	const [first, end] = visibleRange(items.length, cursor, height || capacity);

	useInput(
		(input, key) => {
			const last = items.length - 1;
			if (key.upArrow || input === "k") onCursor(Math.max(0, cursor - 1));
			else if (key.downArrow || input === "j")
				onCursor(Math.min(last, cursor + 1));
			else if (key.pageUp)
				onCursor(Math.max(0, cursor - Math.max(1, height)));
			else if (key.pageDown)
				onCursor(Math.min(last, cursor + Math.max(1, height)));
			else if (key.home) onCursor(0);
			else if (key.end) onCursor(last);
			else if (key.return && items[cursor]) onChoose(cursor);
		},
		{ isActive: active && focused && items.length > 0 },
	);

	return (
		<Box
			ref={ref}
			height={capacity}
			flexShrink={1}
			minHeight={1}
			flexDirection="column"
			overflow="hidden"
			paddingX={1}
			aria-role="menu"
		>
			{items.slice(first, end).map((item, index) => {
				const selected = focused && first + index === cursor;
				return (
					<Box
						key={item.id}
						flexShrink={0}
						aria-role="menuitem"
						aria-state={{ selected }}
					>
						<Text
							bold={selected}
							color={selected ? palette.accent : undefined}
						>
							{selected ? "> " : "  "}
						</Text>
						<Box flexGrow={1} flexShrink={1} minWidth={0}>
							<Text
								bold={selected}
								color={selected ? palette.accent : undefined}
								wrap="truncate-end"
							>
								{terminalText(item.label)}
								{item.description && (
									<Text dimColor>
										{" "}
										{terminalText(item.description)}
									</Text>
								)}
							</Text>
						</Box>
					</Box>
				);
			})}
		</Box>
	);
}

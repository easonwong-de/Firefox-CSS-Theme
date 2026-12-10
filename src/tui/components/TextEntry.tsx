import {
	Box,
	type DOMElement,
	Text,
	useBoxMetrics,
	useCursor,
	useInput,
	usePaste,
	useWindowSize,
} from "ink";
import { useMemo, useRef, useState } from "react";
import stringWidth from "string-width";

import {
	textEntryCaretRow,
	visibleRange,
	workspaceInset,
} from "../lib/layout.js";
import { SelectionWindow } from "./SelectionWindow.js";

const segmenter = new Intl.Segmenter();

function display(value: string): string {
	return value.replace(/\t/g, "    ").replace(/[\x00-\x1f\x7f-\x9f]/g, "�");
}

export function TextEntry({
	example,
	value,
	multiline,
	active,
	onChange,
	onSubmit,
	treeOffset,
	maxLines,
	last = false,
}: {
	example?: string;
	value: string;
	multiline: boolean;
	active: boolean;
	onChange: (value: string) => void;
	onSubmit?: () => void;
	treeOffset?: number;
	maxLines?: number;
	last?: boolean;
}) {
	const { columns, rows } = useWindowSize();
	const editor = useRef<DOMElement>(null);
	const { height } = useBoxMetrics(editor);
	const { setCursorPosition } = useCursor();
	const [caret, setCaret] = useState(value.length);
	const boundaries = useMemo(
		() =>
			[...segmenter.segment(value)]
				.map(({ index }) => index)
				.concat(value.length),
		[value],
	);
	const position = Math.min(caret, value.length);
	const before = value.slice(0, position);
	const lineStart = before.lastIndexOf("\n") + 1;
	const nextBreak = value.indexOf("\n", position);
	const lineEnd = nextBreak === -1 ? value.length : nextBreak;
	const lineIndex = multiline ? before.split("\n").length - 1 : 0;
	const lines = multiline ? value.split("\n") : [value];
	const treeWidth = treeOffset === undefined ? 0 : 3;
	const gutter = multiline ? Math.max(2, String(lines.length).length) + 1 : 0;
	const width = Math.max(
		4,
		columns - workspaceInset(columns) * 2 - gutter - treeWidth,
	);
	function boundaryAtOrBefore(limit: number): number {
		for (let idx = boundaries.length - 1; idx >= 0; idx -= 1) {
			if (boundaries[idx] <= limit) return boundaries[idx];
		}
		return 0;
	}

	const previous = boundaryAtOrBefore(position - 1);
	const next = boundaries.find((offset) => offset > position) ?? value.length;

	function replace(start: number, end: number, addition = ""): void {
		const text = value.slice(0, start) + addition + value.slice(end);
		onChange(text);
		setCaret(start + addition.length);
	}

	function insert(text: string): void {
		const normalised = text.replace(/\r\n?/g, "\n");
		replace(
			position,
			position,
			multiline ? normalised : normalised.replace(/\n/g, " "),
		);
	}

	function moveLine(direction: "up" | "down"): void {
		const column = position - lineStart;
		if (direction === "up" && lineStart > 0) {
			const end = lineStart - 1;
			const start = value.slice(0, end).lastIndexOf("\n") + 1;
			const desired = Math.min(end, start + column);
			setCaret(boundaryAtOrBefore(desired));
		} else if (direction === "down" && nextBreak !== -1) {
			const start = lineEnd + 1;
			const end = value.indexOf("\n", start);
			const desired = Math.min(
				end === -1 ? value.length : end,
				start + column,
			);
			setCaret(boundaryAtOrBefore(desired));
		}
	}

	usePaste(insert, { isActive: active });
	useInput(
		(input, key) => {
			if (multiline && key.ctrl && (key.return || input === "s"))
				onSubmit?.();
			else if (key.return && !multiline) onSubmit?.();
			else if (key.return && multiline) insert("\n");
			else if (key.leftArrow) setCaret(previous);
			else if (key.rightArrow) setCaret(next);
			else if (key.home || (key.ctrl && input === "a"))
				setCaret(lineStart);
			else if (key.end || (key.ctrl && input === "e")) setCaret(lineEnd);
			else if (multiline && key.upArrow) moveLine("up");
			else if (multiline && key.downArrow) moveLine("down");
			else if (key.backspace) replace(previous, position);
			else if (key.delete) replace(position, next);
			else if (key.ctrl && input === "u") replace(lineStart, position);
			else if (multiline && key.tab) insert("\t");
			else if (
				!key.ctrl &&
				!key.meta &&
				!key.tab &&
				!key.upArrow &&
				!key.downArrow &&
				!key.escape &&
				input
			)
				insert(input);
		},
		{ isActive: active },
	);

	const prefix = display(value.slice(lineStart, position));
	const suffix = display(value.slice(position, lineEnd));
	const leading = [...segmenter.segment(prefix)];
	let used = 0;
	let first = leading.length;
	while (first > 0) {
		const cells = stringWidth(leading[first - 1].segment);
		if (used + cells > width - 2) break;
		used += cells;
		first -= 1;
	}

	const [firstVisible] = visibleRange(lines.length, lineIndex, height);
	setCursorPosition(
		active
			? {
					x:
						workspaceInset(columns) +
						treeWidth +
						gutter +
						used +
						Number(first > 0),
					y: textEntryCaretRow(
						rows,
						treeOffset ?? 0,
						lineIndex,
						firstVisible,
					),
				}
			: undefined,
	);

	const editLine = !value ? (
		<Text dimColor wrap="truncate-end">
			{example || " "}
		</Text>
	) : (
		<Text wrap="truncate-end">
			{first > 0 && "…"}
			{prefix.slice(leading[first]?.index ?? prefix.length)}
			{suffix}
			{!prefix && !suffix && " "}
		</Text>
	);

	return (
		<Box
			ref={editor}
			flexDirection="column"
			flexShrink={1}
			minHeight={1}
			maxHeight={maxLines}
		>
			<SelectionWindow cursor={lineIndex} total={lines.length}>
				{lines.map((line, idx) => (
					<Box
						key={idx}
						flexShrink={0}
						aria-role={active ? "textbox" : undefined}
						aria-state={{ multiline }}
					>
						<Text dimColor>
							{treeWidth > 0 &&
								(idx === firstVisible
									? last
										? "└─ "
										: "├─ "
									: "│  ")}
							{multiline &&
								`${String(idx + 1).padStart(gutter - 1)} `}
						</Text>
						<Box flexShrink={1} minWidth={0}>
							{idx === lineIndex ? (
								editLine
							) : (
								<Text wrap="truncate-end">{display(line)}</Text>
							)}
						</Box>
					</Box>
				))}
			</SelectionWindow>
		</Box>
	);
}

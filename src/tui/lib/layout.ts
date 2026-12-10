const useColour = !process.env.NO_COLOR;

export const palette = {
	accent: useColour ? "cyan" : undefined,
	ok: useColour ? "green" : undefined,
	warning: useColour ? "yellow" : undefined,
	error: useColour ? "red" : undefined,
} as const;

export const minimumTerminal = { columns: 40, rows: 12 };
export function framePadding(rows: number): number {
	return Number(rows >= 18);
}

export function textEntryCaretRow(
	rows: number,
	treeOffset: number,
	lineIndex: number,
	firstVisible: number,
): number {
	return 3 + framePadding(rows) + treeOffset + lineIndex - firstVisible;
}

/** Counts the lines that items take when they wrap at the given width. */
export function wrappedRows(
	sizes: number[],
	width: number,
	gap: number,
): number {
	let rows = 0;
	let used = 0;
	for (const raw of sizes) {
		const size = Math.min(width, raw);
		if (rows === 0 || used + gap + size > width) {
			rows += 1;
			used = size;
		} else {
			used += gap + size;
		}
	}
	return rows;
}

export function workspaceInset(columns: number): number {
	return columns >= 60 ? 2 : columns >= 44 ? 1 : 0;
}

export function terminalText(text: string): string {
	return text.replace(/[\x00-\x1f\x7f-\x9f]/g, " ");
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

export function isTerminalTooSmall(columns: number, rows: number): boolean {
	return columns < minimumTerminal.columns || rows < minimumTerminal.rows;
}

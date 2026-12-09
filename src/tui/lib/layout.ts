export const palette = {
	accent: "cyan",
	ok: "green",
	warning: "yellow",
	error: "red",
} as const;

export const minimumTerminal = { columns: 40, rows: 12 };
export function framePadding(rows: number): number {
	return Number(rows >= 18);
}

export function workspaceInset(columns: number): number {
	return columns >= 60 ? 2 : columns >= 44 ? 1 : 0;
}

export function terminalText(text: string): string {
	return text.replace(/[\x00-\x1f\x7f-\x9f]/g, " ");
}

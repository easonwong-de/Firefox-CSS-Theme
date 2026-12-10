/**
 * Prints plain, single-line CLI output with optional colour.
 *
 * @module
 */

import { styleText } from "node:util";

type Format = Parameters<typeof styleText>[0];

function useColour(stream: NodeJS.WriteStream): boolean {
	return Boolean(stream.isTTY) && !("NO_COLOR" in process.env);
}

/** Colours text when stdout supports it. */
export function paint(format: Format, text: string): string {
	return useColour(process.stdout)
		? styleText(format, text, { validateStream: false })
		: text;
}

function write(
	stream: NodeJS.WriteStream,
	format: Format | undefined,
	text: string,
): void {
	const line =
		format && useColour(stream)
			? styleText(format, text, { validateStream: false })
			: text;
	stream.write(`${line}\n`);
}

/** Prints a plain line. */
export function print(text: string): void {
	write(process.stdout, undefined, text);
}

/** Prints a completed action. */
export function success(text: string): void {
	write(process.stdout, "green", text);
}

/** Prints a progress or hint line. */
export function note(text: string): void {
	write(process.stdout, "dim", text);
}

/** Prints a warning to stderr. */
export function warn(text: string): void {
	write(process.stderr, "yellow", text);
}

/** Prints an error to stderr. */
export function fail(text: string): void {
	write(process.stderr, "red", text);
}

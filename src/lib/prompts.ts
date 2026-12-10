import { confirm, isCancel, select } from "@clack/prompts";

export class PromptCancelled extends Error {
	constructor() {
		super("Operation cancelled.");
	}
}

export function canPrompt(interactive = true): boolean {
	return Boolean(interactive && process.stdin.isTTY && process.stdout.isTTY);
}

export function promptValue<T>(value: T): Exclude<T, symbol> {
	if (isCancel(value)) throw new PromptCancelled();
	return value as Exclude<T, symbol>;
}

export async function confirmAction(
	message: string,
	initialValue = false,
): Promise<void> {
	if (!promptValue(await confirm({ message, initialValue }))) {
		throw new PromptCancelled();
	}
}

export async function confirmDestructiveAction(
	message: string,
	interactive: boolean,
	force?: boolean,
): Promise<void> {
	if (force) return;
	if (!interactive) throw new Error(`${message} Use --force to confirm.`);
	await confirmAction(message);
}

export async function chooseThemeVariant(variants: string[]): Promise<string> {
	return promptValue(
		await select({
			message: "Select a theme variant",
			options: variants.map((value) => ({ value, label: value })),
		}),
	);
}

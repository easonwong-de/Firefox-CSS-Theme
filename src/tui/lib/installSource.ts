import { readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";

import { parse } from "postcss";

import type { classifyThemeInput } from "../../theme-protocols.js";
import type { ResolvedThemePayload } from "../../types.js";

type ClassifiedInput = ReturnType<typeof classifyThemeInput>;

export function validateSourceKind(
	sourceCursor: number,
	source: string,
	kind: ClassifiedInput["kind"],
): void {
	if (
		(sourceCursor === 0 && kind !== "remote") ||
		(sourceCursor === 1 && !/^https?:\/\//i.test(source)) ||
		(sourceCursor === 2 && kind !== "local")
	)
		throw new Error(
			[
				"Enter a GitHub repository.",
				"Enter an HTTP or HTTPS URL.",
				"Enter a local folder or file.",
			][sourceCursor],
		);
}

export function inspectPayload(
	input: ClassifiedInput,
	payload: ResolvedThemePayload,
) {
	const file =
		input.kind === "url"
			? new URL(input.url).pathname
			: input.kind === "local" && statSync(input.targetPath).isFile()
				? input.targetPath
				: undefined;
	const genericCss =
		input.kind === "inline" ||
		Boolean(file && !/^user(chrome|content)\.css$/i.test(basename(file)));
	const sharedEntry = genericCss
		? (payload.chromeEntry ?? payload.contentEntry)
		: undefined;
	if (sharedEntry)
		parse(readFileSync(join(payload.stagingDir, sharedEntry), "utf8"));
	const chooseTargets = Boolean(
		sharedEntry || (payload.chromeEntry && payload.contentEntry),
	);
	return { chooseTargets, sharedEntry };
}

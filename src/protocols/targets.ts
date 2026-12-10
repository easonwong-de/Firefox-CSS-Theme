import { statSync } from "node:fs";
import { basename } from "node:path";

import { styleTargets, targetLabels } from "../lib/stylesheets.js";
import type {
	ResolvedThemePayload,
	StyleTarget,
	ThemeTarget,
} from "../types.js";
import type { ClassifiedThemeInput } from "./inputs.js";

function getSharedEntry(
	input: ClassifiedThemeInput,
	payload: ResolvedThemePayload,
): string | undefined {
	if (
		payload.chromeEntry &&
		payload.contentEntry &&
		payload.chromeEntry !== payload.contentEntry
	) {
		return undefined;
	}
	const filename =
		input.kind === "url"
			? new URL(input.url).pathname
			: input.kind === "local" && statSync(input.targetPath).isFile()
				? input.targetPath
				: undefined;
	const shared =
		input.kind === "inline" ||
		payload.source.targetSelection === "shared" ||
		Boolean(
			filename &&
			!/^user(chrome|content)\.css$/i.test(basename(filename)),
		);
	return shared ? (payload.chromeEntry ?? payload.contentEntry) : undefined;
}

export function getThemeTargetSelection(
	input: ClassifiedThemeInput,
	payload: ResolvedThemePayload,
): {
	options: readonly ThemeTarget[];
	suggested: ThemeTarget;
	sharedEntry?: string;
} {
	const targets: StyleTarget[] = styleTargets.filter(
		(target) => payload[`${target}Entry`],
	);
	const sharedEntry = getSharedEntry(input, payload);
	if (targets.length < 2) {
		return { options: [], suggested: targets[0] ?? "chrome", sharedEntry };
	}
	return { options: ["both", ...targets], suggested: "both", sharedEntry };
}

export function selectThemeTarget(
	payload: ResolvedThemePayload,
	target: ThemeTarget,
	sharedEntry?: string,
): ResolvedThemePayload {
	if (target === "both") return payload;

	const entry = sharedEntry ?? payload[`${target}Entry`];
	if (!entry)
		throw new Error(
			`The theme does not provide ${targetLabels[target]} CSS.`,
		);
	return {
		...payload,
		source: {
			...payload.source,
			targetSelection: sharedEntry ? "shared" : "fixed",
		},
		chromeEntry: target === "chrome" ? entry : undefined,
		contentEntry: target === "content" ? entry : undefined,
	};
}

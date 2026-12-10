import { resolveRemoteUpdatePayload } from "../theme-protocols.js";
import { replaceThemePayloadInPlace } from "../theme-store.js";
import type { InstalledThemeEntry } from "../types.js";

export function isUpdatable({ source }: InstalledThemeEntry): boolean {
	return source.type === "remote" && Boolean(source.repo);
}

export async function updateTheme(
	profilePath: string,
	theme: InstalledThemeEntry,
	signal?: AbortSignal,
) {
	if (signal?.aborted) return;
	const target =
		!theme.targets.chrome && theme.targets.content ? "content" : "chrome";
	const payload = await resolveRemoteUpdatePayload(theme.source, target);
	try {
		if (!signal?.aborted)
			return replaceThemePayloadInPlace(profilePath, theme.id, payload);
	} finally {
		payload.cleanup();
	}
}

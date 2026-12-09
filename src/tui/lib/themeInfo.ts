import type { InstalledThemeEntry, TargetBinding } from "../../types.js";
import { formatDate } from "./utils.js";

export interface ThemeRow {
	entry: InstalledThemeEntry;
	binding: TargetBinding;
}

export function describeTheme(
	{ entry, binding }: ThemeRow,
	source?: string,
): [string, string][] {
	const ref = [entry.source.ref, entry.source.commit?.slice(0, 7)]
		.filter(Boolean)
		.join(" · ");
	const updated =
		entry.source.type === "remote" || Boolean(entry.source.repo)
			? entry.source.remoteUpdatedAt
			: entry.updatedAt;
	return [
		["Source", source ?? entry.source.localPath ?? binding.entryFile],
		...(ref ? [["Ref", ref] as [string, string]] : []),
		["Installed", formatDate(entry.installedAt)],
		["Updated", updated ? formatDate(updated) : "Unavailable"],
	];
}

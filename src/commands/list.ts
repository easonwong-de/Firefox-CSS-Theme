import { log } from "@clack/prompts";

import { inspectTargetProfile } from "../lib/management.js";
import {
	countActiveThemes,
	getNumberedTargetItems,
	readMetaManifest,
} from "../lib/manifest.js";
import { listProfiles } from "../lib/profiles.js";
import { styleTargets, targetLabels } from "../lib/stylesheets.js";
import type {
	ListCommandOptions,
	StyleTarget,
	ThemeMetaManifest,
} from "../types.js";

/** Formats the numbered themes for userChrome or userContent. */
function formatTargetList(
	target: StyleTarget,
	manifest: ThemeMetaManifest,
): string[] {
	const items = getNumberedTargetItems(manifest, target);
	const label = targetLabels[target];
	if (items.length === 0) return [`  ${label}: (none)`];

	return [
		`  ${label}:`,
		...items.map(({ index, entry, binding }) => {
			const status = binding.enabled ? "enabled" : "disabled";
			const origin =
				entry.source.repo ||
				entry.source.localPath ||
				entry.source.type;
			return `    ${index}. ${entry.name} [${status}] (${origin})`;
		}),
	];
}

/** Lists detected Firefox profiles and their active theme counts. */
export async function listProfileSummaries(): Promise<void> {
	const profiles = listProfiles();
	if (profiles.length === 0) {
		log.warn(
			"No Firefox profiles detected in the default configuration directory.",
		);
		return;
	}

	log.info("Detected Firefox profiles:");
	for (const [index, profile] of profiles.entries()) {
		const defaultBadge = profile.isDefault ? " (default)" : "";
		let count: number | undefined;
		try {
			count = countActiveThemes(profile.path);
		} catch (error) {
			log.warn(
				`Could not read themes for "${profile.name}": ${error instanceof Error ? error.message : String(error)}`,
			);
		}
		const active =
			count === undefined
				? "active count unavailable"
				: `${count} active`;
		log.message(
			`  ${index + 1} ${profile.name}${defaultBadge} · ${active}\n    ${profile.path}`,
		);
	}
}

/** Lists numbered profiles or the installed themes in cascade order. */
export async function listCommand(
	options: ListCommandOptions = {},
): Promise<void> {
	if (options.profileName === undefined) {
		if (options.target)
			throw new Error("--target requires --profile <number>.");
		return listProfileSummaries();
	}

	const { name, path, state } = await inspectTargetProfile(options);
	if (state === "empty") {
		log.info(`Profile "${name}" has no installed themes.`);
	} else {
		const manifest = readMetaManifest(path);
		log.info(`Installed themes in profile "${name}":`);
		for (const target of options.target ? [options.target] : styleTargets) {
			for (const line of formatTargetList(target, manifest))
				log.message(line);
		}
	}
}

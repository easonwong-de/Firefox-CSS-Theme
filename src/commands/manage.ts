import { log, select } from "@clack/prompts";

import { resolveTargetProfile } from "../lib/profiles.js";
import {
	canPrompt,
	confirmAction,
	confirmDestructiveAction,
	promptValue,
} from "../lib/prompts.js";
import { styleTargets, targetLabels } from "../lib/stylesheets.js";
import {
	describeTheme,
	getThemeSource,
	openThemeSource,
} from "../lib/theme-details.js";
import { isUpdatable, updateTheme } from "../lib/update.js";
import {
	adoptUnmanagedChrome,
	backupUnmanagedChrome,
	getNumberedTargetItems,
	inspectChromeDir,
	moveTargetOrder,
	readMetaManifest,
	removeThemeTarget,
	resolveTargetSelection,
	setThemeEnabled,
} from "../theme-store.js";
import type {
	InstalledThemeEntry,
	ListCommandOptions,
	ProfileCommandOptions,
	RemoveCommandOptions,
	StyleTarget,
	ThemeMetaManifest,
	ToggleCommandOptions,
	UpdateCommandOptions,
} from "../types.js";

const unmanagedMessage = 'This profile has files in "chrome" folder.';

/**
 * Stores unmanaged chrome files, or moves them to backup, before a command
 * continues.
 */
export async function ensureManagedChrome(
	profileDir: string,
	profileName: string,
	interactive: boolean,
	force?: boolean,
): Promise<void> {
	if (inspectChromeDir(profileDir).state !== "unmanaged") return;
	const action = force
		? "keep"
		: interactive
			? promptValue(
					await select({
						message: unmanagedMessage,
						options: [
							{ value: "keep", label: "Store as local theme" },
							{ value: "backup", label: "Move to backup folder" },
						],
					}),
				)
			: undefined;
	if (!action) {
		throw new Error(
			`${unmanagedMessage} Use --force to store them as a local theme.`,
		);
	}
	if (action === "keep") {
		adoptUnmanagedChrome(profileDir);
		log.success('Stored existing files as "custom theme 0".');
	} else {
		const { backupPath } = backupUnmanagedChrome(profileDir);
		log.success(`Moved existing files to ${backupPath}.`);
	}
}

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

async function resolveManagedProfile(
	options: ProfileCommandOptions & { force?: boolean },
) {
	const interactive = canPrompt(options.interactive);
	const profile = await resolveTargetProfile(options.profileName);
	await ensureManagedChrome(
		profile.path,
		profile.name,
		interactive,
		options.force,
	);
	if (inspectChromeDir(profile.path).state !== "managed") {
		throw new Error(`Profile "${profile.name}" has no installed themes.`);
	}
	return {
		...profile,
		interactive,
		manifest: readMetaManifest(profile.path),
	};
}

async function chooseTheme(
	manifest: ThemeMetaManifest,
	message: string,
	target?: StyleTarget,
	filter: (entry: InstalledThemeEntry) => boolean = () => true,
) {
	const items = getNumberedTargetItems(manifest, target).filter(({ entry }) =>
		filter(entry),
	);
	if (items.length === 0)
		throw new Error("No matching installed themes found.");
	return promptValue(
		await select({
			message,
			options: items.map((item) => ({
				value: item,
				label: `${item.index}. ${item.entry.name}`,
				hint: `${targetLabels[item.target]}${item.binding.enabled ? "" : ", disabled"}`,
			})),
		}),
	);
}

async function resolveManagedSelection(
	profile: Awaited<ReturnType<typeof resolveManagedProfile>>,
	options: ListCommandOptions,
	selector: string | undefined,
	action: string,
) {
	if (selector !== undefined)
		return resolveTargetSelection(
			profile.manifest,
			selector,
			options.target,
		);
	if (!profile.interactive) throw new Error("Specify a theme number.");
	return chooseTheme(
		profile.manifest,
		`Select a theme to ${action}`,
		options.target,
	);
}

/** Lists installed themes in cascade order for each selected stylesheet. */
export async function listCommand(
	options: ListCommandOptions = {},
): Promise<void> {
	const interactive = canPrompt(options.interactive);
	const { name, path } = await resolveTargetProfile(options.profileName);
	await ensureManagedChrome(path, name, interactive, options.force);
	const { state } = inspectChromeDir(path);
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

/** Removes one stylesheet binding or the entire installed theme. */
export async function removeCommand(
	selector?: string,
	options: RemoveCommandOptions = {},
): Promise<void> {
	const profile = await resolveManagedProfile(options);
	const { entry, target } = await resolveManagedSelection(
		profile,
		options,
		selector,
		"remove",
	);
	const otherTarget =
		target === "chrome"
			? entry.targets.content
			: target === "content"
				? entry.targets.chrome
				: undefined;
	await confirmDestructiveAction(
		target && otherTarget
			? `Remove "${entry.name}" from ${targetLabels[target]} in profile "${profile.name}"?`
			: `Move "${entry.name}" to the backup folder in profile "${profile.name}"?`,
		profile.interactive,
		options.force,
	);

	const { fullyDeleted, backupPath } = removeThemeTarget(
		profile.path,
		entry.id,
		target,
	);
	log.success(
		fullyDeleted
			? `Moved "${entry.name}" to ${backupPath ?? "the backup folder"}.`
			: `Removed "${entry.name}" from ${target && targetLabels[target]} in profile "${profile.name}".`,
	);
}

/** Updates one remote theme or all remote themes in the profile. */
export async function updateCommand(
	selector?: string,
	options: UpdateCommandOptions = {},
): Promise<void> {
	const profile = await resolveManagedProfile(options);
	const remoteThemes = profile.manifest.themes.filter(isUpdatable);
	let themes: InstalledThemeEntry[];
	if (selector !== undefined) {
		const { entry } = resolveTargetSelection(profile.manifest, selector);
		if (!isUpdatable(entry))
			throw new Error(`"${entry.name}" has no remote source to update.`);
		themes = [entry];
	} else {
		themes = remoteThemes;
	}
	if (themes.length === 0) {
		log.info("No remote themes found to update.");
		return;
	}

	if (!options.force && profile.interactive) {
		await confirmAction(
			`Update ${themes.length} theme(s) in profile "${profile.name}"?`,
			true,
		);
	}
	for (const theme of themes) {
		await updateTheme(profile.path, theme);
		log.success(`Updated "${theme.name}" in profile "${profile.name}".`);
	}
}

/** Enables or disables one binding or every binding of an installed theme. */
export async function toggleCommand(
	selector: string | undefined,
	enabled: boolean,
	options: ToggleCommandOptions = {},
): Promise<void> {
	const profile = await resolveManagedProfile(options);
	const action = enabled ? "enable" : "disable";
	const { entry, target } = await resolveManagedSelection(
		profile,
		options,
		selector,
		action,
	);
	const targets = target
		? [target]
		: styleTargets.filter((target) => entry.targets[target]);
	setThemeEnabled(profile.path, entry.id, enabled, target);
	log.success(
		`${enabled ? "Enabled" : "Disabled"} "${entry.name}" (${targets.map((target) => targetLabels[target]).join(", ")}) in profile "${profile.name}".`,
	);
}

/** Moves a theme one position within a stylesheet's cascade order. */
export async function moveCommand(
	selector: string | undefined,
	options: ListCommandOptions & { direction?: "up" | "down" },
): Promise<void> {
	const profile = await resolveManagedProfile(options);
	const item = await resolveManagedSelection(
		profile,
		options,
		selector,
		"move",
	);
	const direction =
		options.direction ??
		(profile.interactive
			? promptValue(
					await select({
						message: "Choose a direction",
						options: [
							{ value: "up", label: "Up" },
							{ value: "down", label: "Down" },
						],
					}),
				)
			: undefined);
	if (!direction) throw new Error("Specify --up or --down.");

	const next = moveTargetOrder(
		profile.path,
		item.entry.id,
		item.target,
		direction,
	);
	const previousOrder = item.binding.order;
	const items = getNumberedTargetItems(next, item.target);
	const index = items.findIndex(({ entry }) => entry.id === item.entry.id);
	log.info(
		items[index]?.binding.order === previousOrder
			? `"${item.entry.name}" is already at that end of ${targetLabels[item.target]}.`
			: `Moved "${item.entry.name}" to position ${index + 1} of ${items.length} in ${targetLabels[item.target]}.`,
	);
}

/** Prints theme details or opens the source for one stylesheet binding. */
export async function infoCommand(
	selector: string | undefined,
	options: ListCommandOptions & { open?: boolean },
): Promise<void> {
	const profile = await resolveManagedProfile(options);
	const item = await resolveManagedSelection(
		profile,
		options,
		selector,
		options.open ? "open" : "inspect",
	);
	if (options.open) {
		await openThemeSource(getThemeSource(profile.path, item));
	} else {
		log.info(
			`${item.entry.name} (${item.entry.id}) · ${targetLabels[item.target]} · ${item.binding.enabled ? "enabled" : "disabled"}`,
		);
		for (const [label, value] of describeTheme(profile.path, item)) {
			log.message(`  ${label}: ${value}`);
		}
	}
}

/** Moves, enables, or disables one stylesheet binding. */
export async function manageCommand(
	selector: string | undefined,
	options: ListCommandOptions & {
		up?: boolean;
		down?: boolean;
		enable?: boolean;
		disable?: boolean;
	} = {},
): Promise<void> {
	const actions = (
		[
			options.up ? "up" : undefined,
			options.down ? "down" : undefined,
			options.enable ? "enable" : undefined,
			options.disable ? "disable" : undefined,
		] as const
	).filter((action) => action !== undefined);
	if (actions.length !== 1) {
		throw new Error("Specify one of --up, --down, --enable, or --disable.");
	}
	const action = actions[0];
	if (action === "enable" || action === "disable") {
		await toggleCommand(selector, action === "enable", options);
	} else {
		await moveCommand(selector, { ...options, direction: action });
	}
}

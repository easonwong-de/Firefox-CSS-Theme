import { cancel, confirm, isCancel, log, select } from "@clack/prompts";

import { resolveRemoteUpdatePayload } from "../theme-protocols.js";
import {
	getNumberedTargetItems,
	inspectChromeDir,
	readMetaManifest,
	removeThemeTarget,
	replaceThemePayloadInPlace,
	resolveTargetSelection,
	setTargetEnabled,
} from "../theme-store.js";
import type {
	InstalledThemeEntry,
	ListCommandOptions,
	RemoveCommandOptions,
	StyleTarget,
	ThemeMetaManifest,
	ToggleCommandOptions,
	UpdateCommandOptions,
} from "../types.js";
import { resolveTargetProfile } from "./install.js";

function formatTargetList(
	target: StyleTarget,
	manifest: ThemeMetaManifest,
): string[] {
	const items = getNumberedTargetItems(manifest, target);
	const label = target === "chrome" ? "userChrome" : "userContent";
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

async function resolveManagedActionTarget(
	manifest: ThemeMetaManifest,
	selector: string | undefined,
	promptMessage: string,
	isInteractive: boolean,
	explicitTarget?: StyleTarget,
): Promise<{ entry: InstalledThemeEntry; target?: StyleTarget }> {
	if (selector) {
		return resolveTargetSelection(manifest, selector, explicitTarget);
	}
	if (!isInteractive) {
		throw new Error("Theme number, name, or ID is required.");
	}

	const items = getNumberedTargetItems(manifest, explicitTarget);
	if (items.length === 0) throw new Error("No installed themes found.");

	const picked = await select({
		message: promptMessage,
		options: items.map((item) => ({
			value: String(item.index),
			label: `${item.index}. ${item.entry.name}`,
			hint: `${item.target === "chrome" ? "userChrome" : "userContent"}${item.binding.enabled ? "" : ", disabled"}`,
		})),
	});
	if (isCancel(picked)) {
		cancel("Operation cancelled.");
		process.exit(130);
	}
	return resolveTargetSelection(manifest, picked as string);
}

/** Lists installed themes in the target Firefox profile. */
export async function listCommand(
	options: ListCommandOptions = {},
): Promise<void> {
	const { profileName, profileDir } = await resolveTargetProfile(
		options.profileName,
	);
	const { state } = inspectChromeDir(profileDir);
	if (state === "empty") {
		log.info(`Profile "${profileName}" has no installed themes.`);
		return;
	}
	if (state === "unmanaged") {
		log.warn(
			`Profile "${profileName}" has unmanaged files in chrome/. Run "npx firefox-css-theme" to manage them.`,
		);
		return;
	}

	const manifest = readMetaManifest(profileDir);
	log.info(`Installed themes in profile "${profileName}":`);
	const targets: StyleTarget[] = options.target
		? [options.target]
		: ["chrome", "content"];
	for (const target of targets) {
		for (const line of formatTargetList(target, manifest))
			log.message(line);
	}
}

/** Removes an installed theme from a profile target or completely. */
export async function removeCommand(
	selector?: string,
	options: RemoveCommandOptions = {},
): Promise<void> {
	const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
	const { profileName, profileDir } = await resolveTargetProfile(
		options.profileName,
		isInteractive,
	);
	if (inspectChromeDir(profileDir).state !== "managed") {
		throw new Error(
			`Profile "${profileName}" does not have managed themes yet.`,
		);
	}

	const manifest = readMetaManifest(profileDir);
	const { entry, target } = await resolveManagedActionTarget(
		manifest,
		selector,
		"Select a theme to remove:",
		isInteractive,
		options.target,
	);

	if (!options.force && isInteractive) {
		const scope = target ? `${target} target` : "profile";
		const ok = await confirm({
			message: `Remove "${entry.name}" from ${scope} "${profileName}"?`,
			initialValue: false,
		});
		if (isCancel(ok) || !ok) {
			cancel("Operation cancelled.");
			process.exit(130);
		}
	}

	const { fullyDeleted } = removeThemeTarget(profileDir, entry.id, target);
	log.success(
		fullyDeleted
			? `Removed "${entry.name}" completely from profile "${profileName}".`
			: `Removed "${entry.name}" (${target}) from profile "${profileName}".`,
	);
}

/** Updates one remote theme or all remote themes in a profile. */
export async function updateCommand(
	selector?: string,
	options: UpdateCommandOptions = {},
): Promise<void> {
	const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
	const { profileName, profileDir } = await resolveTargetProfile(
		options.profileName,
		isInteractive,
	);
	if (inspectChromeDir(profileDir).state !== "managed") {
		throw new Error(
			`Profile "${profileName}" does not have managed themes yet.`,
		);
	}

	const manifest = readMetaManifest(profileDir);
	const targetsToUpdate = selector
		? [resolveTargetSelection(manifest, selector).entry]
		: manifest.themes.filter(
				(theme) => theme.source.type === "remote" && theme.source.repo,
			);
	if (targetsToUpdate.length === 0) {
		log.info("No remote themes found to update.");
		return;
	}

	if (!options.force && isInteractive) {
		const ok = await confirm({
			message: `Update ${targetsToUpdate.length} theme(s) in profile "${profileName}"?`,
			initialValue: true,
		});
		if (isCancel(ok) || !ok) {
			cancel("Operation cancelled.");
			process.exit(130);
		}
	}

	for (const theme of targetsToUpdate) {
		if (theme.source.type !== "remote" || !theme.source.repo) {
			log.warn(
				`Skipped "${theme.name}": only remote themes can be updated.`,
			);
			continue;
		}
		const preferredTarget: StyleTarget =
			!theme.targets.chrome && theme.targets.content
				? "content"
				: "chrome";
		const payload = await resolveRemoteUpdatePayload(
			theme.source,
			preferredTarget,
		);
		try {
			replaceThemePayloadInPlace(profileDir, theme.id, payload);
			log.success(`Updated "${theme.name}" in profile "${profileName}".`);
		} finally {
			payload.cleanup();
		}
	}
}

/** Enables or disables an installed theme for the given target. */
export async function toggleCommand(
	selector: string | undefined,
	enabled: boolean,
	options: ToggleCommandOptions = {},
): Promise<void> {
	const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
	const { profileName, profileDir } = await resolveTargetProfile(
		options.profileName,
		isInteractive,
	);
	if (inspectChromeDir(profileDir).state !== "managed") {
		throw new Error(
			`Profile "${profileName}" does not have managed themes yet.`,
		);
	}

	const manifest = readMetaManifest(profileDir);
	const { entry, target: resolvedTarget } = await resolveManagedActionTarget(
		manifest,
		selector,
		`Select a theme to ${enabled ? "enable" : "disable"}:`,
		isInteractive,
		options.target,
	);

	const targetsToToggle: StyleTarget[] = resolvedTarget
		? [resolvedTarget]
		: (["chrome", "content"] as StyleTarget[]).filter(
				(target) => entry.targets[target] !== undefined,
			);
	if (targetsToToggle.length === 0) {
		throw new Error(`Theme "${entry.name}" has no active targets.`);
	}

	for (const target of targetsToToggle) {
		setTargetEnabled(profileDir, entry.id, target, enabled);
	}
	log.success(
		`${enabled ? "Enabled" : "Disabled"} "${entry.name}" (${targetsToToggle.join(", ")}) in profile "${profileName}".`,
	);
}

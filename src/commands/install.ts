import { existsSync, readdirSync } from "node:fs";

import {
	cancel,
	confirm,
	intro,
	isCancel,
	log,
	outro,
	select,
} from "@clack/prompts";

import { getProfileDir, listProfiles, selectProfile } from "../lib/profiles.js";
import { resolveThemeInput } from "../theme-protocols.js";
import {
	adoptUnmanagedChrome,
	applyThemePayload,
	getChromeDir,
	inspectChromeDir,
} from "../theme-store.js";
import type { InstallCommandOptions } from "../types.js";

/** Resolves a profile name interactively or falls back to the default profile. */
export async function resolveTargetProfile(
	explicitProfile?: string,
	isInteractive: boolean = Boolean(
		process.stdin.isTTY && process.stdout.isTTY,
	),
): Promise<{ profileName: string; profileDir: string }> {
	let profileName = explicitProfile;

	if (!profileName) {
		const profiles = listProfiles();
		if (profiles.length === 0) {
			throw new Error("No Firefox profile detected.");
		}
		const fallbackProfile =
			profiles.find((profile) => profile.isDefault) || profiles[0];
		if (!fallbackProfile) throw new Error("No Firefox profile detected.");
		profileName =
			isInteractive && profiles.length > 1
				? await selectProfile(profiles)
				: fallbackProfile.name;
	}

	return { profileName: profileName, profileDir: getProfileDir(profileName) };
}

async function confirmExistingFiles(
	profileName: string,
	append: boolean,
	isInteractive: boolean,
): Promise<boolean> {
	if (!isInteractive) {
		log.warn(
			append
				? `Unmanaged theme files found in profile "${profileName}". Use --force to keep them as "custom theme 0" before installing.`
				: `Existing theme files found in profile "${profileName}". Use --force to replace them.`,
		);
		return false;
	}

	const shouldProceed = await confirm({
		message: append
			? `Keep the unmanaged files in "${profileName}" as "custom theme 0" and install alongside them?`
			: `Replace existing theme files in profile "${profileName}"?`,
		initialValue: false,
	});
	if (isCancel(shouldProceed) || !shouldProceed) {
		cancel("Operation cancelled.");
		process.exit(130);
	}
	return true;
}

/**
 * Installs a theme into a Firefox profile, optionally preserving existing
 * themes.
 */
export async function installCommand(
	options: InstallCommandOptions = {},
): Promise<void> {
	const append = Boolean(options.append);
	const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
	if (isInteractive)
		intro(
			append
				? "firefox-css-theme install --append"
				: "firefox-css-theme install",
		);

	const { profileName, profileDir } = await resolveTargetProfile(
		options.profileName,
		isInteractive,
	);

	const { state } = inspectChromeDir(profileDir);
	const chromeDir = getChromeDir(profileDir);
	const needsConfirmation = append
		? state === "unmanaged"
		: state !== "empty" ||
			(existsSync(chromeDir) && readdirSync(chromeDir).length > 0);
	if (
		needsConfirmation &&
		!options.force &&
		!(await confirmExistingFiles(profileName, append, isInteractive))
	) {
		return;
	}

	const payload = await resolveThemeInput({
		source: options.source,
		css: options.css,
		target: options.target,
		variant: options.variant,
		chooseVariant: isInteractive
			? async (variants) => {
					const picked = await select({
						message: "Select theme variant:",
						options: variants.map((v) => ({ value: v, label: v })),
					});
					if (isCancel(picked)) {
						cancel("Operation cancelled.");
						process.exit(130);
					}
					return picked as string;
				}
			: undefined,
	});

	try {
		if (append && inspectChromeDir(profileDir).state === "unmanaged") {
			if (state !== "unmanaged") {
				throw new Error(
					"Unmanaged theme files appeared during installation. Reopen the profile and try again.",
				);
			}
			adoptUnmanagedChrome(profileDir);
			log.info('Saved existing chrome files as "custom theme 0".');
		}

		const { entry, manifest } = applyThemePayload(
			profileDir,
			payload,
			append ? "add" : "install",
		);
		for (const warning of payload.warnings) {
			log.warn(warning);
		}
		const appliedTargets = [
			entry.targets.chrome ? "userChrome" : null,
			entry.targets.content ? "userContent" : null,
		]
			.filter(Boolean)
			.join(" & ");

		const result = `Installed "${entry.name}" (${appliedTargets}) into profile "${profileName}".`;
		if (isInteractive) {
			outro(result);
		} else {
			log.success(result);
		}
		if (append)
			log.info(
				`Total themes tracked in profile: ${manifest.themes.length}`,
			);
	} finally {
		payload.cleanup();
	}
}

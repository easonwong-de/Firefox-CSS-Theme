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
	eraseChromeDir,
	getChromeDir,
	inspectChromeDir,
	readMetaManifest,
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

async function prepareChromeForInstallOrAdd(
	profileDir: string,
	profileName: string,
	mode: "install" | "add",
	force: boolean | undefined,
	isInteractive: boolean,
): Promise<boolean> {
	const { state } = inspectChromeDir(profileDir);
	const chromeDir = getChromeDir(profileDir);

	if (mode === "install") {
		const hasContent =
			state !== "empty" ||
			(existsSync(chromeDir) && readdirSync(chromeDir).length > 0);
		if (!hasContent || force) return true;

		if (!isInteractive) {
			log.warn(
				`Existing theme files found in profile "${profileName}". Use --force to proceed without warning.`,
			);
			return false;
		}

		const shouldProceed = await confirm({
			message: `Existing theme files will be overwritten in profile "${profileName}". Proceed?`,
			initialValue: false,
		});
		if (isCancel(shouldProceed) || !shouldProceed) {
			cancel("Operation cancelled.");
			process.exit(130);
		}
		return true;
	}

	if (state !== "unmanaged") return true;

	if (force) {
		adoptUnmanagedChrome(profileDir);
		log.info('Saved existing chrome files as "custom theme 0".');
		return true;
	}

	if (!isInteractive) {
		log.warn(
			`Unmanaged theme files found in profile "${profileName}". Use --force to save them as "custom theme 0" before adding.`,
		);
		return false;
	}

	const choice = await select({
		message: `Unmanaged theme files found in "${profileName}". How would you like to handle them?`,
		options: [
			{ value: "save", label: 'Save existing theme as "custom theme 0"' },
			{ value: "erase", label: "Erase existing theme files" },
		],
	});
	if (isCancel(choice)) {
		cancel("Operation cancelled.");
		process.exit(130);
	}

	if (choice === "save") {
		adoptUnmanagedChrome(profileDir);
		log.info('Saved existing chrome files as "custom theme 0".');
	} else {
		eraseChromeDir(profileDir);
		log.info("Erased existing chrome files.");
	}
	return true;
}

async function runInstallOrAdd(
	mode: "install" | "add",
	options: InstallCommandOptions = {},
): Promise<void> {
	const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
	if (isInteractive) intro(`firefox-css-theme ${mode}`);

	const { profileName, profileDir } = await resolveTargetProfile(
		options.profileName,
		isInteractive,
	);

	const canProceed = await prepareChromeForInstallOrAdd(
		profileDir,
		profileName,
		mode,
		options.force,
		isInteractive,
	);
	if (!canProceed) return;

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
		const { entry } = applyThemePayload(profileDir, payload, mode);
		for (const warning of payload.warnings) {
			log.warn(warning);
		}
		const appliedTargets = [
			entry.targets.chrome ? "userChrome" : null,
			entry.targets.content ? "userContent" : null,
		]
			.filter(Boolean)
			.join(" & ");

		const verb = mode === "install" ? "Installed" : "Added";
		if (isInteractive) {
			outro(
				`${verb} "${entry.name}" (${appliedTargets}) into profile "${profileName}".`,
			);
		} else {
			log.success(
				`${verb} "${entry.name}" (${appliedTargets}) into profile "${profileName}".`,
			);
		}
	} finally {
		payload.cleanup();
	}

	if (mode === "add") {
		const manifest = readMetaManifest(profileDir);
		log.info(`Total themes tracked in profile: ${manifest.themes.length}`);
	}
}

/** Replaces active profile stylesheets with the specified theme source. */
export async function installCommand(
	options: InstallCommandOptions = {},
): Promise<void> {
	await runInstallOrAdd("install", options);
}

/** Appends a theme on top of already installed themes in a Firefox profile. */
export async function addCommand(
	options: InstallCommandOptions = {},
): Promise<void> {
	await runInstallOrAdd("add", options);
}

import { log } from "@clack/prompts";

import type { ListCommandOptions, ProfileCommandOptions } from "../types.js";
import {
	inspectChromeDir,
	readMetaManifest,
	resolveTargetSelection,
} from "./manifest.js";
import { resolveTargetProfile } from "./profiles.js";
import { handleUnmanagedChrome } from "./store.js";

export async function inspectTargetProfile(options: ProfileCommandOptions) {
	const profile = await resolveTargetProfile(options.profileName);
	let { state } = inspectChromeDir(profile.path);
	if (state === "unmanaged") {
		log.success(
			handleUnmanagedChrome(profile.path, options.unmanaged).message,
		);
		state = "managed";
	}
	return { ...profile, state };
}

/** Loads installed theme metadata for a numbered or default profile. */
export async function resolveManagedProfile(options: ProfileCommandOptions) {
	const profile = await inspectTargetProfile(options);
	if (profile.state === "empty") {
		throw new Error(`Profile "${profile.name}" has no installed themes.`);
	}
	return { ...profile, manifest: readMetaManifest(profile.path) };
}

/** Resolves a numbered theme in the selected profile. */
export async function resolveManagedSelection(
	selector: string,
	options: ListCommandOptions,
) {
	if (!selector)
		throw new Error(
			"Specify a theme number from `list --profile <number>`.",
		);
	const profile = await resolveManagedProfile(options);
	const item = resolveTargetSelection(
		profile.manifest,
		selector,
		options.target,
	);
	return { profile, item };
}

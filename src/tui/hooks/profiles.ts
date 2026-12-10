import { useState } from "react";

import {
	countActiveThemes,
	createEmptyManifest,
	inspectChromeDir,
	readMetaManifest,
} from "../../lib/manifest.js";
import { listProfiles } from "../../lib/profiles.js";
import type { ProfileInfo, ThemeMetaManifest } from "../../types.js";
import { errorMessage } from "../lib/feedback.js";

export function useProfiles() {
	const [{ profiles, discoveryError }] = useState(() => {
		try {
			return { profiles: listProfiles(), discoveryError: undefined };
		} catch (error) {
			return { profiles: [], discoveryError: errorMessage(error) };
		}
	});
	const [activeCounts, setActiveCounts] = useState(() =>
		Object.fromEntries(
			profiles.map((profile) => [
				profile.path,
				activeThemeCount(profile.path),
			]),
		),
	);
	const [profileCursor, setProfileCursor] = useState(() =>
		Math.max(
			0,
			profiles.findIndex((p) => p.isDefault),
		),
	);
	const [activeProfile, setActiveProfile] = useState<ProfileInfo | null>(
		null,
	);
	const [unmanagedCursor, setUnmanagedCursor] = useState(0);

	function open(profile: ProfileInfo): ThemeMetaManifest | undefined {
		const { state } = inspectChromeDir(profile.path);
		const manifest =
			state === "managed"
				? readMetaManifest(profile.path)
				: createEmptyManifest();
		setActiveProfile(profile);
		if (state === "unmanaged") {
			setUnmanagedCursor(0);
			return undefined;
		}
		return manifest;
	}

	function close(): void {
		setActiveCounts(
			Object.fromEntries(
				profiles.map((profile) => [
					profile.path,
					activeThemeCount(profile.path),
				]),
			),
		);
		setActiveProfile(null);
	}

	return {
		profiles,
		discoveryError,
		activeCounts,
		profileCursor,
		setProfileCursor,
		activeProfile,
		unmanagedCursor,
		setUnmanagedCursor,
		open,
		close,
	};
}

export type ProfilesWorkflow = ReturnType<typeof useProfiles>;

function activeThemeCount(profileDir: string): number | undefined {
	try {
		return countActiveThemes(profileDir);
	} catch {
		return undefined;
	}
}

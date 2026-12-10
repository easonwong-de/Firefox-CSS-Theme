/**
 * Creates temporary Firefox profiles and manages their preview sessions.
 *
 * @module
 */

import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ResolvedThemePayload, UnmanagedChromeAction } from "../types.js";
import { ATBC_ADDON_ID, ATBC_DOWNLOAD_URL, firefoxManager } from "./firefox.js";
import { getChromeDir, inspectChromeDir } from "./manifest.js";
import { applyThemePayload, handleUnmanagedChrome } from "./store.js";

/** Creates a temporary profile and removes it if preparation fails. */
export function createPreviewProfile(
	prepare: (profileDir: string) => void,
): string {
	const dir = mkdtempSync(join(tmpdir(), "fct-preview-"));
	try {
		prepare(dir);
		return dir;
	} catch (error) {
		rmSync(dir, { recursive: true, force: true });
		throw error;
	}
}

/**
 * Copies the profile's chrome directory and user.js when present, then handles
 * unmanaged chrome files in the copy.
 */
function seedPreviewProfile(
	sourceProfile: string,
	previewProfile: string,
	unmanaged?: UnmanagedChromeAction,
): void {
	const chromeDir = getChromeDir(sourceProfile);
	const userJs = join(sourceProfile, "user.js");
	if (existsSync(chromeDir)) {
		cpSync(chromeDir, getChromeDir(previewProfile), { recursive: true });
	}
	if (existsSync(userJs)) cpSync(userJs, join(previewProfile, "user.js"));
	if (inspectChromeDir(previewProfile).state === "unmanaged")
		handleUnmanagedChrome(previewProfile, unmanaged);
}

/**
 * Creates a temporary Firefox profile with the chrome/ and user.js files from
 * an existing profile.
 */
export function preparePreviewProfileDir(
	sourceProfile: string,
	unmanaged?: UnmanagedChromeAction,
): string {
	return createPreviewProfile((dir) =>
		seedPreviewProfile(sourceProfile, dir, unmanaged),
	);
}

/**
 * Creates a temporary Firefox profile with a theme applied. The theme is
 * appended to an existing profile's setup when one is given.
 */
export function prepareThemePreviewDir(
	payload: ResolvedThemePayload,
	sourceProfile?: string,
	unmanaged?: UnmanagedChromeAction,
): { profileDir: string; name: string } {
	let name = "theme";
	const profileDir = createPreviewProfile((dir) => {
		if (sourceProfile) seedPreviewProfile(sourceProfile, dir, unmanaged);
		name = applyThemePayload(
			dir,
			payload,
			sourceProfile ? "add" : "install",
		).entry.name;
	});
	return { profileDir, name };
}

/** Installs Adaptive Tab Bar Colour into the running preview. */
async function installPreviewAtbc(): Promise<void> {
	if (await firefoxManager.isAddonInstalled(ATBC_ADDON_ID)) return;
	await firefoxManager.installAddonFromUrl(ATBC_DOWNLOAD_URL);
}

/**
 * Runs Firefox until the preview closes or is cancelled, then removes the
 * temporary profile.
 */
export async function runPreview({
	profileDir,
	binaryPath,
	atbc,
	signal,
	onOpen,
	onClosing,
	onWarning,
}: {
	profileDir: string;
	binaryPath?: string;
	atbc?: boolean;
	signal: AbortSignal;
	onOpen: () => void;
	onClosing: () => void;
	onWarning?: (message: string) => void;
}): Promise<void> {
	try {
		if (signal.aborted) return;

		await firefoxManager.initialiseBrowser(
			binaryPath,
			undefined,
			false,
			false,
			profileDir,
		);
		let onAbort: (() => void) | undefined;
		try {
			if (atbc && !signal.aborted) {
				await installPreviewAtbc().catch((error: unknown) =>
					onWarning?.(
						`Failed to install Adaptive Tab Bar Colour: ${error instanceof Error ? error.message : String(error)}`,
					),
				);
			}
			if (!signal.aborted) onOpen();
			if (!signal.aborted) {
				const cancelled = new Promise<void>((resolve) => {
					onAbort = resolve;
					signal.addEventListener("abort", onAbort, { once: true });
				});
				await Promise.race([
					cancelled,
					firefoxManager.waitForWindowClose(),
				]);
			}
		} finally {
			if (onAbort) signal.removeEventListener("abort", onAbort);
			try {
				onClosing();
			} finally {
				await firefoxManager.terminateBrowser();
			}
		}
	} finally {
		rmSync(profileDir, { recursive: true, force: true });
	}
}

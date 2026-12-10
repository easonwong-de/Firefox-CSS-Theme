/**
 * Creates temporary Firefox profiles and manages their preview sessions.
 *
 * @module
 */

import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { firefoxManager } from "./firefox.js";
import { getChromeDir } from "./manifest.js";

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

/** Copies the profile's chrome directory and user.js when present. */
function seedPreviewProfile(
	sourceProfile: string,
	previewProfile: string,
): void {
	const chromeDir = getChromeDir(sourceProfile);
	const userJs = join(sourceProfile, "user.js");
	if (existsSync(chromeDir)) {
		cpSync(chromeDir, getChromeDir(previewProfile), { recursive: true });
	}
	if (existsSync(userJs)) cpSync(userJs, join(previewProfile, "user.js"));
}

/**
 * Creates a temporary Firefox profile with the chrome/ and user.js files from
 * an existing profile.
 */
export function preparePreviewProfileDir(sourceProfile: string): string {
	return createPreviewProfile((dir) =>
		seedPreviewProfile(sourceProfile, dir),
	);
}

/**
 * Runs Firefox until the preview closes or is cancelled, then removes the
 * temporary profile.
 */
export async function runPreview({
	profileDir,
	binaryPath,
	signal,
	onOpen,
	onClosing,
}: {
	profileDir: string;
	binaryPath?: string;
	signal: AbortSignal;
	onOpen: () => void;
	onClosing: () => void;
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

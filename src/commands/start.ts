import { existsSync } from "node:fs";
import path from "node:path";

import {
	ATBC_ADDON_ID,
	ATBC_DOWNLOAD_URL,
	firefoxManager,
} from "../lib/firefox.js";
import { fail, note, success, warn } from "../lib/output.js";
import { resolveProfileNumber } from "../lib/profiles.js";
import { ROOT_USER_CHROME_ID, ROOT_USER_CONTENT_ID } from "../lib/registry.js";
import {
	compileCssFile,
	stylesheetNames,
	styleTargets,
} from "../lib/stylesheets.js";
import { fileWatcher, type WatchedTarget } from "../lib/watcher.js";
import type { StartCommandOptions, StyleTarget } from "../types.js";

export { ATBC_ADDON_ID, ATBC_DOWNLOAD_URL } from "../lib/firefox.js";

const rootStyleIds: Record<StyleTarget, string> = {
	chrome: ROOT_USER_CHROME_ID,
	content: ROOT_USER_CONTENT_ID,
};

let isShuttingDown = false;

/** Installs Adaptive Tab Bar Colour into the browser if not already installed. */
export async function installAtbcAddon(
	downloadUrl: string = ATBC_DOWNLOAD_URL,
): Promise<void> {
	try {
		const isInstalled =
			await firefoxManager.isAddonInstalled(ATBC_ADDON_ID);
		if (isInstalled) {
			note("Adaptive Tab Bar Colour already installed.");
			return;
		}

		note("Installing Adaptive Tab Bar Colour…");
		await firefoxManager.installAddonFromUrl(downloadUrl);
		success("Installed Adaptive Tab Bar Colour.");
	} catch (error) {
		warn(
			`Failed to install Adaptive Tab Bar Colour: ${error instanceof Error ? error.message : error}`,
		);
	}
}

/**
 * Shuts down the active file watcher, terminates the browser instance, and
 * exits the process.
 */
async function handleShutdown(): Promise<void> {
	if (isShuttingDown) return;
	isShuttingDown = true;
	process.off("SIGINT", handleShutdown);
	process.off("SIGTERM", handleShutdown);
	note("Closing Firefox…");
	await fileWatcher.close().catch(() => {});
	await firefoxManager.terminateBrowser().catch(() => {});
	process.exit(0);
}

/**
 * Compiles a stylesheet file and injects the output into the browser chrome or
 * content context.
 */
async function processAndInjectCss(
	srcPath: string,
	id: string,
	target: StyleTarget,
): Promise<string[] | undefined> {
	if (!existsSync(srcPath)) {
		if (target === "content") {
			await firefoxManager.removeContentStyle(id).catch(() => {});
		} else {
			await firefoxManager.removeChromeStyle(id).catch(() => {});
		}
		return undefined;
	}

	try {
		const compilationResult = await compileCssFile(srcPath);

		if (target === "content") {
			await firefoxManager.injectContentStyle(
				compilationResult.css,
				id,
				srcPath,
			);
		} else {
			await firefoxManager.injectChromeStyle(
				compilationResult.css,
				id,
				srcPath,
			);
		}

		success(`Reloaded ${srcPath}.`);
		return compilationResult.importedFiles;
	} catch (error) {
		fail(
			`Build error in ${srcPath}: ${error instanceof Error ? error.message : error}`,
		);
		return undefined;
	}
}

/** Creates and registers a watched stylesheet target for live reloading. */
function createWatchTarget(
	filePath: string,
	id: string,
	targetType: StyleTarget,
): WatchedTarget {
	const target: WatchedTarget = {
		filePaths: [filePath],
		onChange: async () => {
			const importedFiles = await processAndInjectCss(
				filePath,
				id,
				targetType,
			);
			fileWatcher.updateFilePaths(target, [
				filePath,
				...(importedFiles || []),
			]);
		},
	};
	fileWatcher.addTarget(target);
	return target;
}

/**
 * Starts a Firefox instance, compiles and injects theme stylesheets, and
 * initiates live watching.
 */
export async function startCommand(
	options: StartCommandOptions = {},
): Promise<void> {
	const profileName =
		options.profile === undefined
			? undefined
			: resolveProfileNumber(options.profile).name;
	if (profileName) note(`Using profile "${profileName}".`);
	else note("Using a temporary profile.");

	note("Opening Firefox…");
	await firefoxManager.initialiseBrowser(
		options.binaryPath,
		profileName,
		options.headless,
		options.toolbox,
	);

	if (options.atbc) {
		await installAtbcAddon();
	}

	const targets = styleTargets.map((target) =>
		createWatchTarget(
			path.resolve(stylesheetNames[target]),
			rootStyleIds[target],
			target,
		),
	);
	if (options.watch !== false) {
		await fileWatcher.start();
		note("Watching for changes. Press Ctrl+C to quit.");
	} else {
		note("Firefox is running. Press Ctrl+C to quit.");
	}

	for (const target of targets) await target.onChange();
	process.on("SIGINT", handleShutdown);
	process.on("SIGTERM", handleShutdown);
	void firefoxManager.waitForWindowClose().then(handleShutdown);
}

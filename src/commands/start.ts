import { existsSync } from "node:fs";
import path from "node:path";

import { log } from "@clack/prompts";

import { firefoxManager } from "../lib/firefox.js";
import { compileCssFile } from "../lib/stylesheets.js";
import { listProfiles, selectProfile } from "../lib/profiles.js";
import { canPrompt } from "../lib/prompts.js";
import { ROOT_USER_CHROME_ID, ROOT_USER_CONTENT_ID } from "../lib/registry.js";
import { stylesheetNames, styleTargets } from "../lib/stylesheets.js";
import { fileWatcher, type WatchedTarget } from "../lib/watcher.js";
import type { StartCommandOptions, StyleTarget } from "../types.js";

export const ATBC_ADDON_ID = "ATBC@EasonWong";
export const ATBC_DOWNLOAD_URL =
	"https://addons.mozilla.org/firefox/downloads/latest/adaptive-tab-bar-colour/latest.xpi";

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
			log.info("Adaptive Tab Bar Colour is already installed.");
			return;
		}

		log.step("Installing Adaptive Tab Bar Colour...");
		await firefoxManager.installAddonFromUrl(downloadUrl);
		log.success("Installed Adaptive Tab Bar Colour.");
	} catch (error) {
		log.warn(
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
	log.step("Shutting down Firefox...");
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

		log.success(`Reloaded ${id} (${srcPath})`);
		return compilationResult.importedFiles;
	} catch (error) {
		log.error(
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
	let profileName = options.profileName;

	if (!profileName && canPrompt(options.interactive)) {
		const profiles = listProfiles();
		if (profiles.length > 0) {
			const selected = await selectProfile(profiles, {
				includeTemp: true,
			});
			if (selected !== "temporary") profileName = selected;
		}
	}
	if (profileName === "temporary") profileName = undefined;

	if (profileName) {
		log.info(`Using profile: ${profileName}`);
	} else {
		log.info("Using temporary profile.");
	}

	log.step("Launching Firefox instance...");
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
		log.info("Live watcher active. Press Ctrl+C to quit.");
	} else {
		log.info("Firefox running. Press Ctrl+C to quit.");
	}

	for (const target of targets) await target.onChange();
	process.on("SIGINT", handleShutdown);
	process.on("SIGTERM", handleShutdown);
	void firefoxManager.waitForWindowClose().then(handleShutdown);
}

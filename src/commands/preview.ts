import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { cancel, intro, isCancel, log, select } from "@clack/prompts";

import { firefoxManager } from "../lib/firefox.js";
import { resolveThemeInput } from "../theme-protocols.js";
import { applyThemePayload, getChromeDir } from "../theme-store.js";
import type { PreviewCommandOptions } from "../types.js";

/**
 * Creates a lightweight temporary Firefox profile directory seeded with the
 * chrome/ and user.js files from an existing profile.
 */
export function preparePreviewProfileDir(sourceProfileDir: string): string {
	const tempDir = mkdtempSync(path.join(os.tmpdir(), "fct-preview-"));
	const chromeDir = getChromeDir(sourceProfileDir);
	const userJsPath = path.join(sourceProfileDir, "user.js");

	if (existsSync(chromeDir)) {
		cpSync(chromeDir, path.join(tempDir, "chrome"), { recursive: true });
	}
	if (existsSync(userJsPath)) {
		cpSync(userJsPath, path.join(tempDir, "user.js"));
	}

	return tempDir;
}

/**
 * Launches a temporary Firefox profile with the specified theme input and
 * closes when the user presses Esc/Ctrl+C or exits Firefox.
 */
export async function previewCommand(
	options: PreviewCommandOptions = {},
): Promise<void> {
	const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
	if (isInteractive) intro("firefox-css-theme preview");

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

	const tempProfileDir = mkdtempSync(path.join(os.tmpdir(), "fct-preview-"));
	let themeName = "theme";

	try {
		const { entry } = applyThemePayload(tempProfileDir, payload, "install");
		themeName = entry.name;
		for (const warning of payload.warnings) {
			log.warn(warning);
		}
	} finally {
		payload.cleanup();
	}

	log.step(`Launching temporary Firefox preview for "${themeName}"...`);

	try {
		await firefoxManager.initialiseBrowser(
			options.binaryPath,
			undefined,
			false,
			false,
			tempProfileDir,
		);
	} catch (error) {
		rmSync(tempProfileDir, { recursive: true, force: true });
		throw error;
	}

	log.info(
		`Previewing "${themeName}" in a temporary profile. Press Esc or Ctrl+C to quit.`,
	);

	await new Promise<void>((resolve) => {
		let settled = false;
		const prevRawMode = process.stdin.isTTY
			? process.stdin.isRaw
			: undefined;

		const shutdown = async (): Promise<void> => {
			if (settled) return;
			settled = true;

			process.off("SIGINT", onSignal);
			process.off("SIGTERM", onSignal);
			if (process.stdin.isTTY) {
				process.stdin.off("data", onStdinData);
				process.stdin.setRawMode(Boolean(prevRawMode));
				process.stdin.pause();
			}

			log.step("Closing preview Firefox...");
			await firefoxManager.terminateBrowser().catch(() => {});
			rmSync(tempProfileDir, { recursive: true, force: true });
			resolve();
		};

		const onSignal = (): void => {
			void shutdown();
		};

		const onStdinData = (chunk: Buffer): void => {
			if (
				chunk.includes(0x03) ||
				(chunk.length === 1 && chunk[0] === 0x1b)
			) {
				void shutdown();
			}
		};

		process.on("SIGINT", onSignal);
		process.on("SIGTERM", onSignal);

		if (process.stdin.isTTY) {
			process.stdin.setRawMode(true);
			process.stdin.resume();
			process.stdin.on("data", onStdinData);
		}

		void firefoxManager.waitForWindowClose().then(() => {
			void shutdown();
		});
	});
}

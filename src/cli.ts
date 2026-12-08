#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";

import { log } from "@clack/prompts";
import { Command } from "commander";

import { createCommand } from "./commands/create.js";
import { addCommand, installCommand } from "./commands/install.js";
import {
	listCommand,
	removeCommand,
	toggleCommand,
	updateCommand,
} from "./commands/manage.js";
import { startMcpServer } from "./commands/mcp.js";
import { previewCommand } from "./commands/preview.js";
import { profilesCommand } from "./commands/profiles.js";
import { startCommand } from "./commands/start.js";
import { startTui } from "./tui/App.js";
import type { InstallCommandOptions, StyleTarget } from "./types.js";

const pkgJson = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { name: string; version: string; description: string };

const program = new Command();

function resolveCliTarget(options: {
	target?: StyleTarget;
	chrome?: boolean;
	content?: boolean;
}): StyleTarget | undefined {
	if (options.content) return "content";
	if (options.chrome) return "chrome";
	return options.target;
}

function registerThemeInputOptions(cmd: Command): Command {
	return cmd
		.argument(
			"[source]",
			"GitHub user/repo, URL, local path, or CSS string",
		)
		.option("--css <string>", "Inline CSS string to install")
		.option(
			"-t, --target <target>",
			"Target stylesheet for inline CSS: chrome or content",
		)
		.option("--chrome", "Target userChrome.css for inline CSS")
		.option("--content", "Target userContent.css for inline CSS")
		.option("--variant <name>", "Variant name for ffcss.yaml themes");
}

function registerThemeSourceOptions(cmd: Command): Command {
	return registerThemeInputOptions(cmd)
		.option("-p, --profile <name>", "Firefox profile name")
		.option("-f, --force", "Proceed without warning");
}

function toInstallOptions(
	source: string | undefined,
	options: {
		profile?: string;
		css?: string;
		target?: StyleTarget;
		chrome?: boolean;
		content?: boolean;
		variant?: string;
		force?: boolean;
	},
): InstallCommandOptions {
	return {
		source: source,
		profileName: options.profile,
		css: options.css,
		target: resolveCliTarget(options),
		variant: options.variant,
		force: options.force,
	};
}

program
	.name("firefox-css-theme")
	.description(pkgJson.description)
	.version(pkgJson.version, "-v, --version", "Show version number")
	.action(async () => {
		if (!process.stdin.isTTY || !process.stdout.isTTY) {
			program.outputHelp();
			return;
		}
		await startTui();
	});

program
	.command("create")
	.description("Scaffold a new Firefox CSS theme project")
	.option("-n, --name <name>", "Theme name")
	.option(
		"-t, --target <target>",
		"Stylesheet target: chrome, content, or both",
	)
	.option("-f, --force", "Proceed without warning")
	.action(
		async (options: {
			name?: string;
			target?: "chrome" | "content" | "both";
			force?: boolean;
		}) => {
			await createCommand({
				name: options.name,
				target: options.target,
				force: options.force,
			});
		},
	);

program
	.command("start")
	.description(
		"Launch Firefox with live stylesheet bundling and hot-reloading",
	)
	.option("-b, --binary <path>", "Path to Firefox executable")
	.option("-p, --profile <name>", "Firefox profile name")
	.option("--headless", "Run in headless mode")
	.option("--atbc", "Start with Adaptive Tab Bar Colour")
	.option("--no-toolbox", "Disable Browser Toolbox")
	.option("--no-watch", "Disable file watching")
	.action(
		async (options: {
			binary?: string;
			profile?: string;
			headless?: boolean;
			atbc?: boolean;
			toolbox: boolean;
			watch: boolean;
		}) => {
			await startCommand({
				binaryPath: options.binary,
				profileName: options.profile,
				headless: options.headless,
				atbc: options.atbc,
				toolbox: options.toolbox,
				watch: options.watch,
			});
		},
	);

registerThemeSourceOptions(
	program
		.command("install")
		.description(
			"Install a theme into a Firefox profile (replaces existing)",
		),
).action(async (source: string | undefined, options) => {
	await installCommand(toInstallOptions(source, options));
});

registerThemeSourceOptions(
	program
		.command("add")
		.description("Apply a patch on top of installed profile themes"),
).action(async (source: string | undefined, options) => {
	await addCommand(toInstallOptions(source, options));
});

registerThemeInputOptions(
	program
		.command("preview")
		.description("Preview a theme in a temporary Firefox profile"),
)
	.option("-b, --binary <path>", "Path to Firefox executable")
	.action(
		async (
			source: string | undefined,
			options: {
				css?: string;
				target?: StyleTarget;
				chrome?: boolean;
				content?: boolean;
				variant?: string;
				binary?: string;
			},
		) => {
			await previewCommand({
				source: source,
				css: options.css,
				target: resolveCliTarget(options),
				variant: options.variant,
				binaryPath: options.binary,
			});
		},
	);

program
	.command("list")
	.alias("ls")
	.description("List installed themes in a Firefox profile")
	.option("-p, --profile <name>", "Firefox profile name")
	.option("-t, --target <target>", "Filter by target: chrome or content")
	.action(async (options: { profile?: string; target?: StyleTarget }) => {
		await listCommand({
			profileName: options.profile,
			target: options.target,
		});
	});

program
	.command("remove [theme]")
	.aliases(["rm", "uninstall"])
	.description("Remove an installed theme by number, name, or ID")
	.option("-p, --profile <name>", "Firefox profile name")
	.option("-t, --target <target>", "Remove only from chrome or content")
	.option("-f, --force", "Proceed without confirmation")
	.action(
		async (
			theme: string | undefined,
			options: {
				profile?: string;
				target?: StyleTarget;
				force?: boolean;
			},
		) => {
			await removeCommand(theme, {
				profileName: options.profile,
				target: options.target,
				force: options.force,
			});
		},
	);

program
	.command("update [theme]")
	.description("Update remote GitHub themes in a Firefox profile")
	.option("-p, --profile <name>", "Firefox profile name")
	.option("-f, --force", "Proceed without confirmation")
	.action(
		async (
			theme: string | undefined,
			options: { profile?: string; force?: boolean },
		) => {
			await updateCommand(theme, {
				profileName: options.profile,
				force: options.force,
			});
		},
	);

program
	.command("enable [theme]")
	.description("Enable an installed theme")
	.option("-p, --profile <name>", "Firefox profile name")
	.option("-t, --target <target>", "Target: chrome or content")
	.action(
		async (
			theme: string | undefined,
			options: { profile?: string; target?: StyleTarget },
		) => {
			await toggleCommand(theme, true, {
				profileName: options.profile,
				target: options.target,
			});
		},
	);

program
	.command("disable [theme]")
	.description("Disable an installed theme")
	.option("-p, --profile <name>", "Firefox profile name")
	.option("-t, --target <target>", "Target: chrome or content")
	.action(
		async (
			theme: string | undefined,
			options: { profile?: string; target?: StyleTarget },
		) => {
			await toggleCommand(theme, false, {
				profileName: options.profile,
				target: options.target,
			});
		},
	);

program
	.command("profiles")
	.description("List detected Firefox profiles")
	.action(async () => {
		await profilesCommand();
	});

program
	.command("mcp")
	.description("Start the Model Context Protocol (MCP) server")
	.option("-b, --binary <path>", "Path to Firefox executable")
	.option("-p, --profile <name>", "Firefox profile name")
	.allowUnknownOption()
	.action(async (options: { binary?: string; profile?: string }) => {
		await startMcpServer({
			binaryPath: options.binary,
			profileName: options.profile,
		});
	});

/** Main CLI entry point for command parsing and execution. */
async function main(): Promise<void> {
	const scriptBinaryName = path.basename(process.argv[1] || "");

	if (
		scriptBinaryName === "firefox-css-theme-mcp" ||
		scriptBinaryName === "firefox-css-theme-mcp.js"
	) {
		await startMcpServer();
		return;
	}

	await program.parseAsync(process.argv);
}

main().catch((error) => {
	log.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
});

#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";

import { Command, Option } from "commander";

import { createCommand } from "./commands/create.js";
import { infoCommand } from "./commands/info.js";
import { installCommand } from "./commands/install.js";
import { listCommand } from "./commands/list.js";
import { manageCommand } from "./commands/manage.js";
import { startMcpServer } from "./commands/mcp.js";
import { previewCommand } from "./commands/preview.js";
import { removeCommand } from "./commands/remove.js";
import { startCommand } from "./commands/start.js";
import { updateCommand } from "./commands/update.js";
import { resolveProfileNumber } from "./lib/profiles.js";
import { canPrompt } from "./lib/prompts.js";
import { styleTargets } from "./lib/stylesheets.js";
import type {
	CreateCommandOptions,
	StyleTarget,
	ThemeInputOptions,
	ThemeTarget,
	UnmanagedChromeAction,
} from "./types.js";

const { version, description } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string; description: string };
const program = new Command();
const themeTargets = ["both", ...styleTargets];
const createTargets = [...styleTargets, "both"];

interface ProfileFlags {
	profile?: string;
}

function profileOptions(options: ProfileFlags) {
	const { unmanaged } = program.opts<{ unmanaged: UnmanagedChromeAction }>();
	return { profileName: options.profile, unmanaged };
}

function themeSource(options: {
	local?: string | boolean;
	github?: string;
	url?: string;
	css?: string;
}): Pick<ThemeInputOptions, "source" | "css"> | undefined {
	if (typeof options.local === "string") return { source: options.local };
	if (options.local === true) return { source: "." };
	if (options.github !== undefined) return { source: options.github };
	if (options.url !== undefined) return { source: options.url };
	if (options.css !== undefined) return { css: options.css };
	return undefined;
}

function profileOption(command: Command): Command {
	return command.requiredOption(
		"-p, --profile <profile>",
		"Required profile number from list",
	);
}

function temporaryProfileOption(command: Command): Command {
	return command.option(
		"-p, --profile <profile>",
		'Profile number from list or "temporary". Defaults to a temporary profile',
	);
}

function profileName(selector?: string): string | undefined {
	if (selector === undefined || selector === "temporary") return undefined;
	return resolveProfileNumber(selector).name;
}

function targetOption(
	command: Command,
	description = "Choose userChrome or userContent",
): Command {
	return command.addOption(
		new Option("-t, --target <target>", description).choices(styleTargets),
	);
}

function themeAction(name: string, description: string): Command {
	return profileOption(
		program
			.command(name)
			.description(description)
			.argument("<theme>", "Theme number from list --profile <number>"),
	);
}

program
	.name("firefox-css-theme")
	.description(description)
	.configureHelp({ showGlobalOptions: true })
	.version(version, "-v, --version", "Show version number")
	.addOption(
		new Option(
			"--unmanaged <action>",
			"How to handle unmanaged chrome files",
		)
			.choices([
				"backup",
				"store",
				"purge",
			] satisfies UnmanagedChromeAction[])
			.default("backup"),
	)
	.action(async () => {
		if (!canPrompt()) {
			program.outputHelp();
			return;
		}
		const { startTui } = await import("./tui/App.js");
		await startTui(version);
	});

program
	.command("create")
	.description("Scaffold a new Firefox CSS theme project")
	.option(
		"-n, --name <name>",
		'Theme name. Use "." for the current directory',
		"my-firefox-theme",
	)
	.addOption(
		new Option(
			"-t, --target <target>",
			"Include userChrome, userContent, or both",
		)
			.choices(createTargets)
			.default("chrome"),
	)
	.action(createCommand);

temporaryProfileOption(
	program
		.command("start")
		.description("Launch Firefox with live CSS bundling and reloading"),
)
	.option("-b, --binary <path>", "Path to Firefox executable")
	.option("--headless", "Run in headless mode")
	.option("--atbc", "Start with Adaptive Tab Bar Colour")
	.option("--no-toolbox", "Disable Browser Toolbox")
	.option("--no-watch", "Disable file watching")
	.action(
		async (
			options: ProfileFlags & {
				binary?: string;
				headless?: boolean;
				atbc?: boolean;
				toolbox: boolean;
				watch: boolean;
			},
		) =>
			startCommand({
				profileName: profileName(options.profile),
				binaryPath: options.binary,
				headless: options.headless,
				atbc: options.atbc,
				toolbox: options.toolbox,
				watch: options.watch,
			}),
	);

profileOption(
	program
		.command("install")
		.description("Install a theme into a Firefox profile"),
)
	.addOption(
		new Option(
			"--local [path]",
			"Local folder or file. Uses the current directory when no source is given",
		).conflicts(["github", "url", "css"]),
	)
	.addOption(
		new Option(
			"--github <repo>",
			"GitHub repository, such as owner/repo",
		).conflicts(["url", "local", "css"]),
	)
	.addOption(
		new Option("--url <url>", "Theme URL").conflicts([
			"github",
			"local",
			"css",
		]),
	)
	.addOption(
		new Option("--css <string>", "CSS snippet").conflicts([
			"github",
			"url",
			"local",
		]),
	)
	.addOption(
		new Option(
			"-t, --target <target>",
			"Install for userChrome, userContent, or both",
		)
			.choices(themeTargets)
			.default("both"),
	)
	.option(
		"--variant <name>",
		"Select an ffcss.yaml variant. Defaults to the first declared",
	)
	.option("--overwrite", "Replace installed themes and back up the old setup")
	.option(
		"--delete",
		"Permanently delete replaced themes. Requires --overwrite",
	)
	.action(
		async (
			options: ProfileFlags & {
				local?: string | boolean;
				github?: string;
				url?: string;
				css?: string;
				target?: ThemeTarget;
				variant?: string;
				overwrite?: boolean;
				delete?: boolean;
			},
		) => {
			await installCommand({
				...profileOptions(options),
				...themeSource(options),
				target: options.target,
				variant: options.variant,
				overwrite: options.overwrite,
				delete: options.delete,
			});
		},
	);

program
	.command("preview")
	.description("Preview a theme or a Firefox profile setup")
	.option(
		"-p, --profile <number>",
		"Required when previewing a profile setup. Get profile numbers from list",
	)
	.addOption(
		new Option(
			"--local [path]",
			"Local folder or file. Defaults to the current directory",
		).conflicts(["github", "url", "css", "profile"]),
	)
	.addOption(
		new Option(
			"--github <repo>",
			"GitHub repository, such as owner/repo",
		).conflicts(["url", "local", "css", "profile"]),
	)
	.addOption(
		new Option("--url <url>", "Theme URL").conflicts([
			"github",
			"local",
			"css",
			"profile",
		]),
	)
	.addOption(
		new Option("--css <string>", "CSS snippet").conflicts([
			"github",
			"url",
			"local",
			"profile",
		]),
	)
	.addOption(
		new Option(
			"-t, --target <target>",
			"Preview userChrome, userContent, or both",
		)
			.choices(themeTargets)
			.default("both"),
	)
	.option(
		"--variant <name>",
		"Select an ffcss.yaml variant. Defaults to the first declared",
	)
	.option("-b, --binary <path>", "Path to Firefox executable")
	.action(
		async (
			options: ProfileFlags & {
				local?: string | boolean;
				github?: string;
				url?: string;
				css?: string;
				target?: ThemeTarget;
				variant?: string;
				binary?: string;
			},
		) => {
			const source = themeSource(options);
			if (source === undefined && options.profile === undefined) {
				throw new Error(
					"Specify --profile <number> or a theme source.",
				);
			}
			return previewCommand({
				profileName: options.profile,
				...source,
				target: options.target,
				variant: options.variant,
				binaryPath: options.binary,
			});
		},
	);

targetOption(
	program
		.command("list")
		.alias("ls")
		.description(
			"List numbered profiles or themes for userChrome and userContent",
		)
		.option("-p, --profile <number>", "List themes in this profile"),
	"Show userChrome or userContent. Theme numbers stay shared",
).action(async (options: ProfileFlags & { target?: StyleTarget }) =>
	listCommand({ ...profileOptions(options), target: options.target }),
);

themeAction("remove", "Remove a theme from userChrome or userContent")
	.aliases(["rm", "uninstall"])
	.option(
		"--delete",
		"Permanently delete files once the theme is absent from both userChrome and userContent",
	)
	.action(
		async (theme: string, options: ProfileFlags & { delete?: boolean }) =>
			removeCommand(theme, {
				...profileOptions(options),
				delete: options.delete,
			}),
	);

profileOption(
	program
		.command("update")
		.description("Update one remote theme, or every remote theme")
		.argument(
			"[theme]",
			"Theme number from list --profile <number>. Defaults to all remote themes",
		),
).action(async (theme: string | undefined, options: ProfileFlags) =>
	updateCommand(theme, profileOptions(options)),
);

themeAction("manage", "Move, enable, or disable a theme")
	.addOption(
		new Option("--up", "Move the theme up").conflicts([
			"down",
			"enable",
			"disable",
		]),
	)
	.addOption(
		new Option("--down", "Move the theme down").conflicts([
			"up",
			"enable",
			"disable",
		]),
	)
	.addOption(
		new Option("--enable", "Enable the theme").conflicts([
			"up",
			"down",
			"disable",
		]),
	)
	.addOption(
		new Option("--disable", "Disable the theme").conflicts([
			"up",
			"down",
			"enable",
		]),
	)
	.action(
		async (
			theme: string,
			options: ProfileFlags & {
				up?: boolean;
				down?: boolean;
				enable?: boolean;
				disable?: boolean;
			},
		) =>
			manageCommand(theme, {
				...profileOptions(options),
				up: options.up,
				down: options.down,
				enable: options.enable,
				disable: options.disable,
			}),
	);

themeAction("info", "Print details for a theme number")
	.option("--open", "Open the theme source")
	.action(async (theme: string, options: ProfileFlags & { open?: boolean }) =>
		infoCommand(theme, { ...profileOptions(options), open: options.open }),
	);

temporaryProfileOption(
	program
		.command("mcp")
		.description("Start the Model Context Protocol (MCP) server"),
)
	.option("-b, --binary <path>", "Path to Firefox executable")
	.allowUnknownOption()
	.action(async (options: ProfileFlags & { binary?: string }) =>
		startMcpServer({
			binaryPath: options.binary,
			profileName: profileName(options.profile),
		}),
	);

async function main(): Promise<void> {
	const binary = path.basename(process.argv[1] || "");
	if (
		binary === "firefox-css-theme-mcp" ||
		binary === "firefox-css-theme-mcp.js"
	) {
		await program.parseAsync([
			process.argv[0],
			process.argv[1],
			"mcp",
			...process.argv.slice(2),
		]);
	} else {
		await program.parseAsync(process.argv);
	}
}

main().catch((error: unknown) => {
	console.error(
		`error: ${error instanceof Error ? error.message : String(error)}`,
	);
	process.exitCode = 1;
});

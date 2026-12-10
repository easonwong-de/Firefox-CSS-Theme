#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";

import { Command, Help, Option } from "commander";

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
import { fail } from "./lib/output.js";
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
const createTargets = ["both", ...styleTargets];

interface ProfileFlags {
	profile?: string;
}

interface ThemeFlags extends ProfileFlags {
	theme: string;
}

function profileOptions(options: ProfileFlags) {
	const { unmanaged } = program.opts<{ unmanaged: UnmanagedChromeAction }>();
	return { profile: options.profile, unmanaged };
}

function themeSource(options: {
	github?: string;
	url?: string;
	local?: string | boolean;
	css?: string;
}): Pick<ThemeInputOptions, "source" | "css"> | undefined {
	if (options.github !== undefined) return { source: options.github };
	if (options.url !== undefined) return { source: options.url };
	if (typeof options.local === "string") return { source: options.local };
	if (options.local === true) return { source: "." };
	if (options.css !== undefined) return { css: options.css };
	return undefined;
}

function profileOption(command: Command): Command {
	return command.requiredOption(
		"-p, --profile <number>",
		"Required profile number from list",
	);
}

function freshProfileOption(command: Command): Command {
	return command.option(
		"-p, --profile <number>",
		"Profile number from list. Uses a temporary profile when omitted",
	);
}

function themeAction(name: string, description: string): Command {
	return profileOption(
		program.command(name).description(description),
	).requiredOption(
		"-t, --theme <number>",
		"Required theme number from list --profile <number>",
	);
}

program
	.name("firefox-css-theme")
	.description(description)
	.configureHelp({
		showGlobalOptions: true,
		visibleOptions(this: Help, cmd: Command): Option[] {
			const options = Help.prototype.visibleOptions.call(this, cmd);
			const helpOption = options.find(
				(option) => option.long === "--help",
			);
			const rest = options.filter((option) => option !== helpOption);
			const index =
				rest.findIndex((option) => option.long === "--version") + 1;
			if (!helpOption || index === 0) return options;
			return [...rest.slice(0, index), helpOption, ...rest.slice(index)];
		},
	})
	.version(version, "-v, --version", "Show version number")
	.helpOption("-h, --help", "Show help")
	.addOption(
		new Option(
			"--unmanaged <action>",
			"How to handle unmanaged chrome files",
		)
			.choices([
				"error",
				"backup",
				"store",
				"purge",
			] satisfies UnmanagedChromeAction[])
			.default("error"),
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
	.command("list")
	.alias("ls")
	.description(
		"List numbered profiles or themes for userChrome and userContent",
	)
	.option("-p, --profile <number>", "List themes in this profile")
	.addOption(
		new Option(
			"--target <target>",
			"Show both, userChrome, or userContent. Theme numbers stay shared",
		)
			.choices(themeTargets)
			.default("both"),
	)
	.action(
		async (
			options: ProfileFlags & { target: ThemeTarget },
			command: Command,
		) => {
			if (
				options.profile === undefined &&
				command.getOptionValueSource("target") === "cli"
			)
				throw new Error("--target requires --profile <number>.");
			return listCommand({
				...profileOptions(options),
				target: options.target === "both" ? undefined : options.target,
			});
		},
	);

themeAction("info", "Print details for a theme number")
	.alias("show")
	.option("-o, --open", "Open the theme source")
	.action(async (options: ThemeFlags & { open?: boolean }) =>
		infoCommand(options.theme, {
			...profileOptions(options),
			open: options.open,
		}),
	);

profileOption(
	program
		.command("install")
		.aliases(["i", "add"])
		.description("Install a theme"),
)
	.addOption(
		new Option(
			"-g, --github <repo>",
			"GitHub repository, such as owner/repo",
		).conflicts(["url", "local", "css"]),
	)
	.addOption(
		new Option("-u, --url <url>", "Theme URL").conflicts([
			"github",
			"local",
			"css",
		]),
	)
	.addOption(
		new Option(
			"-l, --local [path]",
			"Local folder or file. Uses the current directory when no source is given",
		).conflicts(["github", "url", "css"]),
	)
	.addOption(
		new Option("-c, --css <string>", "CSS snippet").conflicts([
			"github",
			"url",
			"local",
		]),
	)
	.addOption(
		new Option(
			"--target <target>",
			"Install for both, userChrome, or userContent",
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
				github?: string;
				url?: string;
				local?: string | boolean;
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
		"Profile number from list. Appends the theme to its setup. Uses a clean profile when omitted",
	)
	.addOption(
		new Option(
			"-g, --github <repo>",
			"GitHub repository, such as owner/repo",
		).conflicts(["url", "local", "css"]),
	)
	.addOption(
		new Option("-u, --url <url>", "Theme URL").conflicts([
			"github",
			"local",
			"css",
		]),
	)
	.addOption(
		new Option(
			"-l, --local [path]",
			"Local folder or file. Defaults to the current directory",
		).conflicts(["github", "url", "css"]),
	)
	.addOption(
		new Option("-c, --css <string>", "CSS snippet").conflicts([
			"github",
			"url",
			"local",
		]),
	)
	.addOption(
		new Option(
			"--target <target>",
			"Preview both, userChrome, or userContent",
		)
			.choices(themeTargets)
			.default("both"),
	)
	.option(
		"--variant <name>",
		"Select an ffcss.yaml variant. Defaults to the first declared",
	)
	.option("-b, --binary <path>", "Path to Firefox executable")
	.option("--atbc", "Preview with Adaptive Tab Bar Colour")
	.action(
		async (
			options: ProfileFlags & {
				github?: string;
				url?: string;
				local?: string | boolean;
				css?: string;
				target?: ThemeTarget;
				variant?: string;
				binary?: string;
				atbc?: boolean;
			},
		) => {
			const source = themeSource(options);
			if (source === undefined && options.profile === undefined) {
				throw new Error(
					"Specify --profile <number> or a theme source.",
				);
			}
			return previewCommand({
				...profileOptions(options),
				...source,
				target: options.target,
				variant: options.variant,
				binaryPath: options.binary,
				atbc: options.atbc,
			});
		},
	);

profileOption(
	program
		.command("update")
		.aliases(["up", "upgrade"])
		.description("Update one remote theme, or every remote theme"),
)
	.option(
		"-t, --theme <number>",
		"Theme number from list --profile <number>. Defaults to all remote themes",
	)
	.action(async (options: ProfileFlags & { theme?: string }) =>
		updateCommand(options.theme, profileOptions(options)),
	);

themeAction("manage", "Move, enable, disable, or rename a theme")
	.addOption(
		new Option("--up", "Move the theme up").conflicts([
			"down",
			"enable",
			"disable",
			"rename",
		]),
	)
	.addOption(
		new Option("--down", "Move the theme down").conflicts([
			"up",
			"enable",
			"disable",
			"rename",
		]),
	)
	.addOption(
		new Option("--enable", "Enable the theme").conflicts([
			"up",
			"down",
			"disable",
			"rename",
		]),
	)
	.addOption(
		new Option("--disable", "Disable the theme").conflicts([
			"up",
			"down",
			"enable",
			"rename",
		]),
	)
	.addOption(
		new Option(
			"-r, --rename <name>",
			"Rename a custom or local theme",
		).conflicts(["up", "down", "enable", "disable"]),
	)
	.action(
		async (
			options: ThemeFlags & {
				up?: boolean;
				down?: boolean;
				enable?: boolean;
				disable?: boolean;
				rename?: string;
			},
		) =>
			manageCommand(options.theme, {
				...profileOptions(options),
				up: options.up,
				down: options.down,
				enable: options.enable,
				disable: options.disable,
				rename: options.rename,
			}),
	);

themeAction("remove", "Remove a theme from userChrome or userContent")
	.aliases(["rm", "uninstall"])
	.option(
		"--delete",
		"Permanently delete files once the theme is absent from both userChrome and userContent",
	)
	.action(async (options: ThemeFlags & { delete?: boolean }) =>
		removeCommand(options.theme, {
			...profileOptions(options),
			delete: options.delete,
		}),
	);

program
	.command("create")
	.aliases(["new", "init"])
	.description("Scaffold a new Firefox CSS theme project")
	.option(
		"-n, --name <name>",
		'Theme name. Use "." for the current directory',
		"my-firefox-theme",
	)
	.addOption(
		new Option(
			"--target <target>",
			"Include both, userChrome, or userContent",
		)
			.choices(createTargets)
			.default("chrome"),
	)
	.action(createCommand);

freshProfileOption(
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
				profile: options.profile,
				binaryPath: options.binary,
				headless: options.headless,
				atbc: options.atbc,
				toolbox: options.toolbox,
				watch: options.watch,
			}),
	);

freshProfileOption(
	program
		.command("mcp")
		.description("Start the Model Context Protocol (MCP) server"),
)
	.option("-b, --binary <path>", "Path to Firefox executable")
	.allowUnknownOption()
	.action(async (options: ProfileFlags & { binary?: string }) =>
		startMcpServer({
			binaryPath: options.binary,
			profile: options.profile,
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
	fail(`error: ${error instanceof Error ? error.message : String(error)}`);
	process.exitCode = 1;
});

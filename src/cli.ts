#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";

import { Command, Option } from "commander";

import { createCommand } from "./commands/create.js";
import { installCommand } from "./commands/install.js";
import {
	infoCommand,
	listCommand,
	manageCommand,
	removeCommand,
	updateCommand,
} from "./commands/manage.js";
import { startMcpServer } from "./commands/mcp.js";
import { previewCommand } from "./commands/preview.js";
import { profilesCommand } from "./commands/profiles.js";
import { startCommand } from "./commands/start.js";
import { resolveProfileNumber } from "./lib/profiles.js";
import { canPrompt, PromptCancelled } from "./lib/prompts.js";
import { styleTargets } from "./lib/stylesheets.js";
import type {
	CreateCommandOptions,
	StyleTarget,
	ThemeInputOptions,
	ThemeTarget,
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

function interactive(): boolean {
	return program.opts<{ input: boolean }>().input;
}

function profileOptions(options: ProfileFlags) {
	return { profileName: options.profile, interactive: interactive() };
}

function targetOptions(options: ProfileFlags & { target?: StyleTarget }) {
	return { ...profileOptions(options), target: options.target };
}

function installSource(options: {
	github?: string;
	url?: string;
	local?: string | boolean;
	css?: string;
}): Pick<ThemeInputOptions, "source" | "css"> {
	if (options.css !== undefined) return { css: options.css };
	if (options.github !== undefined) return { source: options.github };
	if (options.url !== undefined) return { source: options.url };
	if (typeof options.local === "string") return { source: options.local };
	return { source: "." };
}

function profileOption(
	command: Command,
	description = "Profile number from list --profile",
): Command {
	return command.option("-p, --profile <number>", description);
}

function profileName(selector?: string): string | undefined {
	if (!selector || selector === "temporary") return selector;
	return resolveProfileNumber(selector).name;
}

function targetOption(
	command: Command,
	description = "Stylesheet for the selected theme",
): Command {
	return command.addOption(
		new Option("-t, --target <target>", description).choices(styleTargets),
	);
}

function forceOption(command: Command): Command {
	return command.option("-f, --force", "Skip confirmation");
}

function themeAction(name: string, description: string): Command {
	return profileOption(
		program
			.command(name)
			.description(description)
			.argument("[theme]", "Theme number from list"),
	);
}

program
	.name("firefox-css-theme")
	.description(description)
	.configureHelp({ showGlobalOptions: true })
	.version(version, "-v, --version", "Show version number")
	.option("--no-input", "Skip interactive prompts and use flags or defaults")
	.action(async () => {
		if (!canPrompt(interactive())) {
			program.outputHelp();
			return;
		}
		const { startTui } = await import("./tui/App.js");
		await startTui(version);
	});

forceOption(
	program
		.command("create")
		.description("Scaffold a new Firefox CSS theme project")
		.option("-n, --name <name>", "Theme name")
		.addOption(
			new Option(
				"-t, --target <target>",
				"Stylesheets to include. Defaults to chrome",
			).choices(createTargets),
		),
).action(async (options: CreateCommandOptions) =>
	createCommand({ ...options, interactive: interactive() }),
);

profileOption(
	program
		.command("start")
		.description(
			"Launch Firefox with live stylesheet bundling and hot-reloading",
		),
	'Profile number, or "temporary"',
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
				...profileOptions(options),
				profileName: profileName(options.profile),
				binaryPath: options.binary,
				headless: options.headless,
				atbc: options.atbc,
				toolbox: options.toolbox,
				watch: options.watch,
			}),
	);

forceOption(
	profileOption(
		program
			.command("install")
			.description("Install a theme into a Firefox profile")
			.addOption(
				new Option(
					"--local [path]",
					"Local folder or file. Defaults to the current directory",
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
				new Option("-t, --target <target>", "Stylesheets to install")
					.choices(themeTargets)
					.default("both"),
			)
			.option("--variant <name>", "Select an ffcss.yaml variant"),
	),
)
	.option("--overwrite", "Overwrite existing themes. This is the default")
	.addOption(
		new Option("--append", "Install alongside existing themes").conflicts(
			"overwrite",
		),
	)
	.action(
		async (
			options: ProfileFlags & {
				github?: string;
				url?: string;
				local?: string | boolean;
				css?: string;
				target?: StyleTarget;
				variant?: string;
				force?: boolean;
				append?: boolean;
			},
		) => {
			const source = installSource(options);
			await installCommand({
				...source,
				target: options.target,
				variant: options.variant,
				...profileOptions(options),
				force: options.force,
				append: options.append,
			});
		},
	);

program
	.command("preview")
	.description(
		"Preview a theme, or a profile setup when --profile is the only selector",
	)
	.option(
		"-p, --profile <number>",
		"Preview this profile's setup. Conflicts with a theme source",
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
		new Option("-t, --target <target>", "Stylesheets to preview")
			.choices(themeTargets)
			.default("both"),
	)
	.option("--variant <name>", "Select an ffcss.yaml variant")
	.option("-b, --binary <path>", "Path to Firefox executable")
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
			},
		) => {
			const explicit =
				options.github !== undefined ||
				options.url !== undefined ||
				options.local !== undefined ||
				options.css !== undefined;
			await previewCommand({
				...(options.profile && !explicit
					? { setup: true }
					: explicit || !interactive()
						? installSource(options)
						: {}),
				target: options.target,
				variant: options.variant,
				...profileOptions(options),
				binaryPath: options.binary,
			});
		},
	);

forceOption(
	targetOption(
		program
			.command("list")
			.alias("ls")
			.description(
				"List numbered profiles, or themes numbered across both stylesheets",
			)
			.option(
				"-p, --profile [number]",
				"Themes in this profile. Omit the number to list profiles",
			),
		"Show one stylesheet. Numbers stay shared across both",
	),
).action(
	async (options: {
		profile?: string | boolean;
		target?: StyleTarget;
		force?: boolean;
	}) => {
		if (options.profile === true) {
			await profilesCommand();
			return;
		}
		await listCommand({
			...targetOptions({
				profile:
					typeof options.profile === "string"
						? options.profile
						: undefined,
				target: options.target,
			}),
			force: options.force,
		});
	},
);

forceOption(
	themeAction(
		"remove",
		"Remove an installed theme or stylesheet binding",
	).aliases(["rm", "uninstall"]),
).action(
	async (
		theme: string | undefined,
		options: ProfileFlags & { force?: boolean },
	) =>
		removeCommand(theme, {
			...profileOptions(options),
			force: options.force,
		}),
);

forceOption(
	profileOption(
		program
			.command("update")
			.description("Update one remote theme, or every remote theme")
			.argument("[theme]", "Theme number from list"),
	),
).action(
	async (
		theme: string | undefined,
		options: ProfileFlags & { force?: boolean },
	) =>
		updateCommand(theme, {
			...profileOptions(options),
			force: options.force,
		}),
);

forceOption(
	themeAction("manage", "Move, enable, or disable a theme binding")
		.addOption(
			new Option("--up", "Move the binding up").conflicts([
				"down",
				"enable",
				"disable",
			]),
		)
		.addOption(
			new Option("--down", "Move the binding down").conflicts([
				"up",
				"enable",
				"disable",
			]),
		)
		.addOption(
			new Option("--enable", "Enable the binding").conflicts([
				"up",
				"down",
				"disable",
			]),
		)
		.addOption(
			new Option("--disable", "Disable the binding").conflicts([
				"up",
				"down",
				"enable",
			]),
		),
).action(
	async (
		theme: string | undefined,
		options: ProfileFlags & {
			force?: boolean;
			up?: boolean;
			down?: boolean;
			enable?: boolean;
			disable?: boolean;
		},
	) =>
		manageCommand(theme, {
			...profileOptions(options),
			force: options.force,
			up: options.up,
			down: options.down,
			enable: options.enable,
			disable: options.disable,
		}),
);

forceOption(themeAction("info", "Print details for a theme number"))
	.option("--open", "Open the theme source")
	.action(
		async (
			theme: string | undefined,
			options: ProfileFlags & { open?: boolean; force?: boolean },
		) =>
			infoCommand(theme, {
				...profileOptions(options),
				open: options.open,
				force: options.force,
			}),
	);

profileOption(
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
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = error instanceof PromptCancelled ? 130 : 1;
});

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const cliPath = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

export function runCli(cwd: string, ...args: string[]) {
	const result = Bun.spawnSync([process.execPath, cliPath, ...args], {
		cwd,
		env: {
			...process.env,
			HOME: cwd,
			USERPROFILE: cwd,
			APPDATA: cwd,
			NO_COLOR: "1",
		},
		stdin: "ignore",
		stdout: "pipe",
		stderr: "pipe",
	});
	const output = result.stdout.toString() + result.stderr.toString();
	return { exitCode: result.exitCode, output };
}

export function cli(cwd: string, ...args: string[]): string {
	const result = runCli(cwd, ...args);
	if (result.exitCode !== 0) throw new Error(result.output);
	return result.output;
}

export function withWorkspace(run: (cwd: string) => void): void {
	const cwd = mkdtempSync(join(tmpdir(), "firefox-css-theme-cli-"));
	try {
		run(cwd);
	} finally {
		rmSync(cwd, { force: true, recursive: true });
	}
}

export function createProfile(cwd: string): string {
	const config =
		process.platform === "darwin"
			? join(cwd, "Library", "Application Support", "Firefox")
			: process.platform === "win32"
				? join(cwd, "Mozilla", "Firefox")
				: join(cwd, ".mozilla", "firefox");
	const profile = join(config, "test.default");
	mkdirSync(profile, { recursive: true });
	writeFileSync(
		join(config, "profiles.ini"),
		"[Profile0]\nName=Test\nIsRelative=1\nPath=test.default\nDefault=1\n",
	);
	return profile;
}

export async function withMcpClient(
	run: (client: Client) => Promise<void>,
): Promise<void> {
	const cwd = mkdtempSync(join(tmpdir(), "firefox-css-theme-mcp-"));
	createProfile(cwd);
	const client = new Client({ name: "command-tests", version: "1.0.0" });
	const transport = new StdioClientTransport({
		command: process.execPath,
		args: [fileURLToPath(import.meta.url), "mcp", "--profile", "1"],
		env: { ...process.env, HOME: cwd, USERPROFILE: cwd, APPDATA: cwd },
	});
	try {
		await client.connect(transport);
		await run(client);
	} finally {
		await client.close();
		rmSync(cwd, { force: true, recursive: true });
	}
}

export function launchMcpBrowser(client: Client) {
	return client.callTool({
		name: "launch_browser",
		arguments: { headless: true, noToolbox: true },
	});
}

if (import.meta.main) {
	const { firefoxManager } = await import("../src/lib/firefox.js");
	let running = false;
	firefoxManager.initialiseBrowser = async (
		_binary,
		profile,
		headless,
		toolbox,
	) => {
		if (profile !== "Test" || headless !== true || toolbox !== false) {
			throw new Error("Unexpected browser launch arguments.");
		}
		running = true;
	};
	firefoxManager.terminateBrowser = async () => {
		running = false;
	};
	firefoxManager.queryElements = async (selector) => {
		if (!running) throw new Error("Firefox is closed.");
		if (selector !== "#nav-bar") return [];
		return [
			{
				tagName: "toolbar",
				id: "nav-bar",
				className: "",
				childCount: 0,
				textContent: "",
				attributes: { id: "nav-bar" },
			},
		];
	};
	firefoxManager.injectContentStyle = async (css, id) => {
		if (!running || !id || !css.includes("color: red")) {
			throw new Error("Unexpected stylesheet injection.");
		}
		return { id, success: true };
	};

	await import("../src/cli.js");
}

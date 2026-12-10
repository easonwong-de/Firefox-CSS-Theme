import { expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { cli, createProfile, runCli, withWorkspace } from "../utils.js";

test("CLI installs local themes and CSS snippets with the selected stylesheets", () => {
	withWorkspace((cwd) => {
		createProfile(cwd);
		const theme = join(cwd, "theme");
		mkdirSync(theme);
		writeFileSync(
			join(theme, "ffcss.yaml"),
			[
				"name: Test theme",
				"userChrome: chrome.css",
				"userContent: content.css",
				"variants:",
				"  light: {}",
				"  dark: {}",
			].join("\n"),
		);
		writeFileSync(join(theme, "chrome.css"), "body { color: red }");
		writeFileSync(join(theme, "content.css"), "body { color: blue }");

		const invalid = runCli(
			cwd,
			"install",
			"--local",
			theme,
			"--variant",
			"missing",
			"--no-input",
		);
		expect(invalid.exitCode).toBe(1);
		expect(invalid.output).toContain('Unknown theme variant "missing"');
		expect(cli(cwd, "list")).toContain("no installed themes");
		cli(
			cwd,
			"install",
			"--local",
			theme,
			"--variant",
			"dark",
			"--target",
			"content",
			"--no-input",
		);
		expect(cli(cwd, "list")).toContain("userChrome: (none)");
		expect(cli(cwd, "info", "1")).toContain("Variant: dark");
		expect(
			runCli(cwd, "preview", "--local", theme, "--profile", "1").exitCode,
		).toBe(1);
		expect(
			runCli(cwd, "install", "--github", "owner/repo", "--local", theme)
				.exitCode,
		).toBe(1);

		const chromeOnly = join(cwd, "chrome-only");
		mkdirSync(chromeOnly);
		writeFileSync(
			join(chromeOnly, "userChrome.css"),
			"body { color: red }",
		);
		cli(cwd, "install", "--local", chromeOnly, "--force", "--no-input");
		const chromeOnlyList = cli(cwd, "list");
		expect(chromeOnlyList).not.toContain("userChrome: (none)");
		expect(chromeOnlyList).toContain("userContent: (none)");
		cli(
			cwd,
			"install",
			"--css",
			"body { color: blue }",
			"--force",
			"--no-input",
		);
		const snippet = cli(cwd, "list");
		expect(snippet).not.toContain("userChrome: (none)");
		expect(snippet).not.toContain("userContent: (none)");
	});
});

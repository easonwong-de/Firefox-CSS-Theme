import { expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { cli, createProfile, runCli, withWorkspace } from "../utils.js";

test("CLI lists, inspects, disables, enables, updates and removes installed themes", () => {
	withWorkspace((cwd) => {
		createProfile(cwd);
		cli(
			cwd,
			"install",
			"--profile",
			"1",
			"--target",
			"chrome",
			"--css",
			"body { color: red }",
		);
		cli(
			cwd,
			"install",
			"--profile",
			"1",
			"--append",
			"--target",
			"content",
			"--css",
			"body { color: blue }",
		);
		const list = () => cli(cwd, "list", "--profile", "1");
		expect(list()).toContain("1. custom theme 0 [enabled]");
		expect(list()).toContain("2. custom theme 1 [enabled]");
		expect(
			cli(cwd, "list", "--profile", "1", "--target", "content"),
		).toContain("2. custom theme 1 [enabled]");
		expect(cli(cwd, "info", "2", "--profile", "1")).toContain(
			"userContent",
		);

		expect(
			runCli(
				cwd,
				"manage",
				"custom theme 0",
				"--disable",
				"--profile",
				"1",
			).exitCode,
		).toBe(1);
		expect(runCli(cwd, "manage", "1", "--profile", "1").exitCode).toBe(1);
		cli(cwd, "manage", "1", "--disable", "--profile", "1");
		expect(list()).toContain("custom theme 0 [disabled]");
		cli(cwd, "manage", "1", "--enable", "--profile", "1");
		expect(list()).toContain("custom theme 0 [enabled]");
		expect(cli(cwd, "update", "--profile", "1")).toContain(
			"No remote themes",
		);

		cli(cwd, "remove", "2", "--profile", "1", "--force");
		expect(list()).toContain("userContent: (none)");
	});
});

test("CLI adopts unmanaged CSS, reorders themes and backs up removed themes", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		mkdirSync(chromeDir);
		writeFileSync(join(chromeDir, "userChrome.css"), "body { color: red }");

		expect(
			runCli(
				cwd,
				"install",
				"--append",
				"--css",
				"body { color: blue }",
				"--no-input",
			).exitCode,
		).toBe(1);
		expect(existsSync(join(chromeDir, "userChrome.css"))).toBe(true);
		cli(
			cwd,
			"install",
			"--append",
			"--target",
			"chrome",
			"--css",
			"body { color: blue }",
			"--force",
			"--no-input",
		);
		expect(cli(cwd, "list", "--profile")).toContain("2 active");
		expect(cli(cwd, "info", "2", "--no-input")).toContain(
			"custom theme 1 (custom-theme-1)",
		);
		cli(cwd, "manage", "2", "--up", "--no-input");
		const stylesheet = readFileSync(
			join(chromeDir, "userChrome.css"),
			"utf8",
		);
		expect(stylesheet.indexOf("custom-theme-1")).toBeLessThan(
			stylesheet.indexOf("custom-theme-0"),
		);

		expect(runCli(cwd, "remove", "1", "--no-input").exitCode).toBe(1);
		cli(cwd, "--no-input", "remove", "1", "--force");
		expect(cli(cwd, "list")).not.toContain("custom theme 1");
		const backups = readdirSync(
			join(chromeDir, ".firefox-css-theme", "backup"),
		);
		expect(backups.some((name) => name.endsWith("custom-theme-1"))).toBe(
			true,
		);
		expect(cli(cwd, "list")).toContain("custom theme 0");
	});
});

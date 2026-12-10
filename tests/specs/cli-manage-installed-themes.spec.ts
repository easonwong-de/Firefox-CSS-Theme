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
			"--target",
			"content",
			"--css",
			"body { color: blue }",
		);
		const list = () => cli(cwd, "list", "-p", "1");
		expect(list()).toContain("1 custom theme 0 userChrome\n");
		expect(list()).toContain("2 custom theme 1 userContent\n");
		expect(
			cli(cwd, "list", "--profile", "1", "--target", "content"),
		).toContain("2 custom theme 1\n");
		expect(cli(cwd, "info", "--profile", "1", "--theme", "2")).toContain(
			"userContent",
		);

		expect(
			runCli(
				cwd,
				"manage",
				"--profile",
				"1",
				"--theme",
				"custom theme 0",
				"--disable",
			).exitCode,
		).toBe(1);
		const missingAction = runCli(
			cwd,
			"manage",
			"--profile",
			"1",
			"--theme",
			"1",
		);
		expect(missingAction.exitCode).toBe(1);
		expect(missingAction.output).toContain(
			"Specify one of --up, --down, --enable, --disable, or --rename.",
		);
		cli(cwd, "manage", "--profile", "1", "--theme", "1", "--disable");
		expect(list()).toContain("1 custom theme 0 userChrome disabled");
		cli(cwd, "manage", "--profile", "1", "--theme", "1", "--enable");
		expect(list()).toContain("1 custom theme 0 userChrome\n");
		cli(cwd, "manage", "-p", "1", "-t", "1", "--rename", " Red ");
		expect(list()).toContain("1 Red userChrome\n");
		expect(
			runCli(cwd, "manage", "-p", "1", "-t", "1", "--rename", " ").output,
		).toContain("Enter a theme name.");
		expect(cli(cwd, "update", "--profile", "1")).toContain(
			"No remote themes",
		);

		cli(cwd, "remove", "--profile", "1", "--theme", "2");
		expect(list()).not.toContain("userContent");
	});
});

test("CLI adopts unmanaged CSS, reorders themes and backs up removed themes", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		mkdirSync(chromeDir);
		writeFileSync(join(chromeDir, "userChrome.css"), "body { color: red }");

		const invalid = runCli(cwd, "install", "-p", "1", "--css", "");
		expect(invalid.exitCode).toBe(1);
		expect(invalid.output).toContain("Specify CSS with --css.");
		expect(readdirSync(chromeDir)).toEqual(["userChrome.css"]);
		expect(readFileSync(join(chromeDir, "userChrome.css"), "utf8")).toBe(
			"body { color: red }",
		);
		cli(
			cwd,
			"install",
			"-p",
			"1",
			"--unmanaged",
			"store",
			"--target",
			"chrome",
			"--css",
			"body { color: blue }",
		);
		expect(cli(cwd, "list")).toContain("1 Test default");
		expect(cli(cwd, "info", "-p", "1", "--theme", "2")).toContain(
			"custom theme 1 userChrome",
		);
		cli(cwd, "manage", "-p", "1", "--theme", "2", "--up");
		const stylesheet = readFileSync(
			join(chromeDir, "userChrome.css"),
			"utf8",
		);
		expect(stylesheet.indexOf("custom-theme-1")).toBeLessThan(
			stylesheet.indexOf("custom-theme-0"),
		);

		cli(cwd, "remove", "-p", "1", "--theme", "1");
		expect(cli(cwd, "list", "-p", "1")).not.toContain("custom theme 1");
		const backups = readdirSync(
			join(chromeDir, ".firefox-css-theme", "backup"),
		);
		expect(backups.some((name) => name.endsWith("custom-theme-1"))).toBe(
			true,
		);
		expect(cli(cwd, "list", "-p", "1")).toContain("custom theme 0");
	});
});

test("CLI stops listing unmanaged chrome files unless --unmanaged is supplied", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		const css = "body { color: red }";
		mkdirSync(chromeDir);
		writeFileSync(join(chromeDir, "userChrome.css"), css);

		cli(cwd, "list");
		expect(readdirSync(chromeDir)).toEqual(["userChrome.css"]);
		const blocked = runCli(cwd, "list", "-p", "1");
		expect(blocked.exitCode).toBe(1);
		expect(blocked.output).toContain("Found unmanaged files in chrome/.");
		expect(readdirSync(chromeDir)).toEqual(["userChrome.css"]);
		expect(cli(cwd, "list", "-p", "1", "--unmanaged", "backup")).toContain(
			"Moved existing files",
		);
		expect(existsSync(join(chromeDir, "userChrome.css"))).toBe(false);
		const backup = join(chromeDir, ".firefox-css-theme", "backup");
		const [entry] = readdirSync(backup);
		expect(
			readFileSync(join(backup, entry, "userChrome.css"), "utf8"),
		).toBe(css);
		cli(cwd, "list", "-p", "1", "--unmanaged", "backup");
		cli(cwd, "install", "-p", "1", "--css", "body { color: blue }");
		expect(readdirSync(backup)).toEqual([entry]);
	});
});

test("CLI purge deletes unmanaged chrome files while preserving older backups", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		const backup = join(chromeDir, ".firefox-css-theme", "backup", "older");
		mkdirSync(backup, { recursive: true });
		writeFileSync(join(backup, "userChrome.css"), "previously backed up");
		mkdirSync(join(chromeDir, "styles"));
		writeFileSync(
			join(chromeDir, "styles", "tabs.css"),
			"body { color: red }",
		);
		writeFileSync(
			join(chromeDir, "userChrome.css"),
			"@import 'styles/tabs.css';",
		);

		const invalid = runCli(
			cwd,
			"list",
			"-p",
			"1",
			"--unmanaged",
			"unknown",
		);
		expect(invalid.exitCode).toBe(1);
		expect(invalid.output).toContain(
			"Allowed choices are error, backup, store, purge",
		);
		expect(existsSync(join(chromeDir, "userChrome.css"))).toBe(true);

		expect(cli(cwd, "--unmanaged", "purge", "list", "-p", "1")).toContain(
			"Permanently deleted unmanaged chrome files.",
		);
		expect(existsSync(join(chromeDir, "userChrome.css"))).toBe(false);
		expect(existsSync(join(chromeDir, "styles"))).toBe(false);
		expect(readdirSync(join(backup, ".."))).toEqual(["older"]);
		expect(readFileSync(join(backup, "userChrome.css"), "utf8")).toBe(
			"previously backed up",
		);
	});
});

test("CLI permanently deletes theme files once absent from userChrome and userContent", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		const storage = join(chromeDir, ".firefox-css-theme");
		const themeDir = join(storage, "themes", "custom-theme-0");
		const backupDir = join(storage, "backup");
		cli(cwd, "install", "-p", "1", "--css", "body { color: red }");

		const shared = runCli(
			cwd,
			"remove",
			"-p",
			"1",
			"--theme",
			"1",
			"--delete",
		);
		expect(shared.exitCode).toBe(1);
		expect(shared.output).toContain("still installed for userContent");
		expect(cli(cwd, "list", "-p", "1")).toContain(
			"2 custom theme 0 userContent",
		);
		expect(existsSync(themeDir)).toBe(true);

		cli(cwd, "remove", "-p", "1", "--theme", "1");
		expect(existsSync(themeDir)).toBe(true);

		const removed = cli(
			cwd,
			"remove",
			"-p",
			"1",
			"--theme",
			"1",
			"--delete",
		);
		expect(removed).toContain('Deleted "custom theme 0"');
		expect(existsSync(themeDir)).toBe(false);
		expect(existsSync(backupDir) ? readdirSync(backupDir) : []).toEqual([]);
		expect(cli(cwd, "list", "-p", "1")).not.toContain("custom theme 0");
	});
});

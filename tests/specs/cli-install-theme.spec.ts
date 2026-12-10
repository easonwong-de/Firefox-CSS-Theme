import { expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { applyThemePayload } from "../../src/lib/store.js";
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
			"-p",
			"1",
			"--local",
			theme,
			"--variant",
			"missing",
		);
		expect(invalid.exitCode).toBe(1);
		expect(invalid.output).toContain('Unknown theme variant "missing"');
		expect(cli(cwd, "list", "-p", "1")).toContain("No themes installed");
		cli(cwd, "install", "-p", "1", "--local", theme);
		expect(cli(cwd, "info", "-p", "1", "--theme", "1")).toContain(
			"Variant: light",
		);
		cli(
			cwd,
			"install",
			"-p",
			"1",
			"--local",
			theme,
			"--variant",
			"dark",
			"--target",
			"content",
			"--overwrite",
		);
		expect(cli(cwd, "list", "-p", "1")).not.toContain("userChrome");
		expect(cli(cwd, "info", "-p", "1", "--theme", "1")).toContain(
			"Variant: dark",
		);
		expect(
			runCli(
				cwd,
				"install",
				"-p",
				"1",
				"--github",
				"owner/repo",
				"--local",
				theme,
			).exitCode,
		).toBe(1);

		const chromeOnly = join(cwd, "chrome-only");
		mkdirSync(chromeOnly);
		writeFileSync(
			join(chromeOnly, "userChrome.css"),
			"body { color: red }",
		);
		cli(cwd, "install", "-p", "1", "--local", chromeOnly);
		expect(cli(cwd, "info", "-p", "1", "--theme", "2")).toContain(
			"Variant: dark",
		);
		cli(cwd, "install", "-p", "1", "--local", chromeOnly, "--overwrite");
		const chromeOnlyList = cli(cwd, "list", "-p", "1");
		expect(chromeOnlyList).toContain("userChrome");
		expect(chromeOnlyList).not.toContain("userContent");
		cli(
			cwd,
			"install",
			"-p",
			"1",
			"--css",
			"body { color: blue }",
			"--overwrite",
		);
		const snippet = cli(cwd, "list", "-p", "1");
		expect(snippet).toContain("userChrome");
		expect(snippet).toContain("userContent");

		writeFileSync(join(cwd, "userChrome.css"), "body { color: red }");
		cli(cwd, "install", "-p", "1", "--overwrite");
		expect(cli(cwd, "list", "-p", "1")).not.toContain("userContent");
	});
});

test("CLI overwrite backs up the replaced setup unless --delete is supplied", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		const storage = join(chromeDir, ".firefox-css-theme");
		const backup = join(storage, "backup");
		const install = (css: string, ...args: string[]) =>
			cli(
				cwd,
				"install",
				"-p",
				"1",
				"--target",
				"chrome",
				"--css",
				css,
				...args,
			);
		const originalCss = "body { color: red }";
		install(originalCss);
		install("body { color: blue }");

		const invalid = runCli(
			cwd,
			"install",
			"-p",
			"1",
			"--delete",
			"--css",
			originalCss,
		);
		expect(invalid.exitCode).toBe(1);
		expect(invalid.output).toContain("--delete requires --overwrite.");
		expect(existsSync(backup)).toBe(false);
		expect(cli(cwd, "list", "-p", "1")).toContain(
			"2 custom theme 1 userChrome\n",
		);

		expect(install("body { color: green }", "--overwrite")).toContain(
			"Moved existing themes",
		);
		const [snapshot] = readdirSync(backup);
		const oldSetup = join(backup, snapshot);
		expect(readdirSync(join(oldSetup, "themes")).sort()).toEqual([
			"custom-theme-0",
			"custom-theme-1",
		]);
		expect(
			readFileSync(
				join(oldSetup, "themes", "custom-theme-0", "userChrome.css"),
				"utf8",
			),
		).toContain(originalCss);
		expect(
			readFileSync(join(oldSetup, "firefox-css-theme.json"), "utf8"),
		).toContain("custom-theme-1");
		expect(cli(cwd, "list", "-p", "1")).not.toContain("custom theme 1");

		install("body { color: purple }", "--overwrite", "--delete");
		expect(readdirSync(backup)).toEqual([snapshot]);
		expect(
			readFileSync(
				join(storage, "themes", "custom-theme-0", "userChrome.css"),
				"utf8",
			),
		).toContain("color: purple");
	});
});

test("CLI stops on unmanaged chrome files unless --unmanaged is supplied", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		const css = "body { color: red }";
		mkdirSync(chromeDir);
		writeFileSync(join(chromeDir, "userChrome.css"), css);

		const invalid = runCli(cwd, "install", "-p", "1", "--css", "");
		expect(invalid.exitCode).toBe(1);
		expect(readdirSync(chromeDir)).toEqual(["userChrome.css"]);
		const blocked = runCli(
			cwd,
			"install",
			"-p",
			"1",
			"--css",
			"body { color: blue }",
		);
		expect(blocked.exitCode).toBe(1);
		expect(blocked.output).toContain("Found unmanaged files in chrome/.");
		expect(readdirSync(chromeDir)).toEqual(["userChrome.css"]);
		cli(
			cwd,
			"install",
			"-p",
			"1",
			"--unmanaged",
			"backup",
			"--css",
			"body { color: blue }",
		);
		const backup = join(chromeDir, ".firefox-css-theme", "backup");
		const [entry] = readdirSync(backup);
		expect(
			readFileSync(join(backup, entry, "userChrome.css"), "utf8"),
		).toBe(css);
		expect(cli(cwd, "list", "-p", "1")).toContain(
			"1 custom theme 0 userChrome\n",
		);
		cli(cwd, "install", "-p", "1", "--css", css);
		const themes = cli(cwd, "list", "-p", "1");
		expect(themes).toContain("1 custom theme 0 userChrome\n");
		expect(themes).toContain("2 custom theme 1 userChrome\n");
		expect(readdirSync(backup)).toEqual([entry]);
	});
});

test("A failed overwrite restores the installed themes before deleting anything", () => {
	withWorkspace((cwd) => {
		const profile = createProfile(cwd);
		const css = "body { color: red }";
		cli(cwd, "install", "-p", "1", "--target", "chrome", "--css", css);

		expect(() =>
			applyThemePayload(
				profile,
				{
					source: { type: "inline", protocol: "raw" },
					stagingDir: join(cwd, "missing"),
					chromeEntry: "userChrome.css",
					warnings: [],
					cleanup: () => {},
				},
				"install",
				"delete",
			),
		).toThrow();
		expect(cli(cwd, "list", "-p", "1")).toContain(
			"custom theme 0 userChrome\n",
		);
		const storage = join(profile, "chrome", ".firefox-css-theme");
		expect(
			readFileSync(
				join(storage, "themes", "custom-theme-0", "userChrome.css"),
				"utf8",
			),
		).toContain(css);
		expect(readdirSync(join(storage, "backup"))).toEqual([]);
	});
});

test("CLI purge removes unmanaged chrome files before installing", () => {
	withWorkspace((cwd) => {
		const chromeDir = join(createProfile(cwd), "chrome");
		mkdirSync(chromeDir);
		writeFileSync(
			join(chromeDir, "userContent.css"),
			"body { color: red }",
		);

		const invalid = runCli(
			cwd,
			"install",
			"-p",
			"1",
			"--unmanaged",
			"purge",
			"--css",
			"",
		);
		expect(invalid.exitCode).toBe(1);
		expect(readdirSync(chromeDir)).toEqual(["userContent.css"]);

		cli(
			cwd,
			"install",
			"-p",
			"1",
			"--unmanaged",
			"purge",
			"--target",
			"chrome",
			"--css",
			"body { color: blue }",
		);
		expect(existsSync(join(chromeDir, "userContent.css"))).toBe(false);
		expect(
			existsSync(join(chromeDir, ".firefox-css-theme", "backup")),
		).toBe(false);
		expect(cli(cwd, "list", "-p", "1")).toContain(
			"1 custom theme 0 userChrome\n",
		);
	});
});

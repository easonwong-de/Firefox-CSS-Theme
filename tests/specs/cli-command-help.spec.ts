import { expect, test } from "bun:test";

import { cli, runCli } from "../utils.js";

test("CLI command help shows supported flags and defaults", () => {
	const cwd = process.cwd();
	const help = cli(cwd);
	expect(help).toContain("Usage: firefox-css-theme");
	expect(help).toContain("--unmanaged <action>");
	expect(help).toContain('default: "error"');
	expect(help).toContain("install|i ");
	expect(cli(cwd, "install", "--help")).toContain("-g, --github");
	expect(help).not.toContain("--force");
	expect(help).not.toContain("--FORCE");
	expect(help).not.toContain("--no-input");
	const start = cli(cwd, "start", "--help");
	expect(start).toContain("--headless");
	expect(start).toContain("--atbc");
	const preview = cli(cwd, "preview", "--help");
	expect(preview).toContain("--css");
	expect(preview).toContain("--github");
	expect(preview).toContain("--local");
	expect(preview).toContain("--profile");
	expect(preview).toContain("--atbc");
	expect(preview).toMatch(/default:\s+"both"/);
	expect(preview).not.toContain("<source>");
	const install = cli(cwd, "install", "--help");
	expect(install).not.toContain("--append");
	expect(install).toContain("--overwrite");
	expect(install).toContain("--delete");
	expect(install).toContain("--unmanaged <action>");
	expect(install).toContain("--github");
	expect(install).toContain("--local");
	expect(install).toMatch(/default:\s+"both"/);
	const sources = ["--github", "--url", "--local", "--css"].map((flag) =>
		install.indexOf(flag),
	);
	expect(sources).toEqual([...sources].sort((a, b) => a - b));
	expect(install.indexOf("--overwrite")).toBeLessThan(
		install.indexOf("--delete"),
	);
	expect(install.indexOf('"both"')).toBeLessThan(install.indexOf('"chrome"'));
	expect(cli(cwd, "list", "--help")).toContain("--profile");
	expect(cli(cwd, "list", "--help")).toMatch(/default:\s+"both"/);
	expect(cli(cwd, "remove", "--help")).toContain("-t, --theme <number>");
	expect(cli(cwd, "update", "--help")).not.toContain("--all");
	expect(cli(cwd, "manage", "--help")).not.toContain("--target");
	expect(cli(cwd, "remove", "--help")).not.toContain("--target");
	expect(cli(cwd, "info", "--help")).not.toContain("--target");
	for (const command of ["manage", "remove", "info"]) {
		const result = runCli(cwd, command, "-p", "1");
		expect(result.exitCode).toBe(1);
		expect(result.output).toContain(
			"required option '-t, --theme <number>' not specified",
		);
	}
});

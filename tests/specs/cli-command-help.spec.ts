import { expect, test } from "bun:test";

import { cli } from "../utils.js";

test("CLI command help shows supported flags and defaults", () => {
	const cwd = process.cwd();
	const start = cli(cwd, "start", "--help");
	expect(start).toContain("--headless");
	expect(start).toContain("--atbc");
	const preview = cli(cwd, "preview", "--help");
	expect(preview).toContain("--css");
	expect(preview).toContain("--github");
	expect(preview).toContain("--local");
	expect(preview).toContain("--profile");
	expect(preview).toContain('default: "both"');
	expect(preview).not.toContain("<source>");
	const install = cli(cwd, "install", "--help");
	expect(install).toContain("--append");
	expect(install).toContain("--overwrite");
	expect(install).toContain("--github");
	expect(install).toContain("--local");
	expect(install).toContain('default: "both"');
	expect(install.indexOf("--local")).toBeLessThan(
		install.indexOf("--github"),
	);
	expect(install.indexOf("--overwrite")).toBeLessThan(
		install.indexOf("--append"),
	);
	expect(install.indexOf('"both"')).toBeLessThan(install.indexOf('"chrome"'));
	expect(cli(cwd, "list", "--help")).toContain("--profile");
	expect(cli(cwd, "update", "--help")).not.toContain("--all");
	expect(cli(cwd, "manage", "--help")).not.toContain("--target");
	expect(cli(cwd, "remove", "--help")).not.toContain("--target");
	expect(cli(cwd, "info", "--help")).not.toContain("--target");
});

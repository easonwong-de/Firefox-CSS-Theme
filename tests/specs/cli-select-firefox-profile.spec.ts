import { expect, test } from "bun:test";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

import { cli, createProfile, runCli, withWorkspace } from "../utils.js";

test("CLI lists Firefox profiles and requires a valid profile number", () => {
	withWorkspace((cwd) => {
		const config = dirname(createProfile(cwd));
		mkdirSync(join(config, "second"));
		appendFileSync(
			join(config, "profiles.ini"),
			"\n[Profile1]\nName=Second\nIsRelative=1\nPath=second\n",
		);
		const profiles = cli(cwd, "list");
		expect(profiles).toContain("1 Test default");
		expect(profiles).toContain("2 Second");
		cli(cwd, "install", "-p", "2", "--css", "body { color: red }");
		expect(cli(cwd, "list", "-p", "2")).toContain("custom theme 0");
		expect(cli(cwd, "list", "-p", "1")).toContain("No themes installed");
		const omitted = runCli(cwd, "list", "--profile");
		expect(omitted.exitCode).toBe(1);
		expect(omitted.output).toContain("argument missing");
		const target = runCli(cwd, "list", "--target", "chrome");
		expect(target.exitCode).toBe(1);
		expect(target.output).toContain("--target requires --profile");
		expect(runCli(cwd, "list", "--target", "both").output).toContain(
			"--target requires --profile",
		);
		const named = runCli(cwd, "list", "--profile", "Test");
		expect(named.exitCode).toBe(1);
		expect(named.output).toContain("Use a profile number");
		const missing = runCli(cwd, "list", "--profile", "9");
		expect(missing.exitCode).toBe(1);
		expect(missing.output).toContain("Profile 9 not found");
	});
});

test("CLI requires an explicit profile for profile commands", () => {
	withWorkspace((cwd) => {
		createProfile(cwd);
		for (const args of [
			["install", "--css", "body { color: red }"],
			["manage", "--theme", "1", "--enable"],
			["remove", "--theme", "1"],
			["info", "--theme", "1"],
			["update"],
		]) {
			const result = runCli(cwd, ...args);
			expect(result.exitCode).toBe(1);
			expect(result.output).toContain("required option '-p, --profile");
		}
		const preview = runCli(cwd, "preview");
		expect(preview.exitCode).toBe(1);
		expect(preview.output).toContain(
			"Specify --profile <number> or a theme source.",
		);
		expect(cli(cwd, "list", "-p", "1")).toContain("No themes installed");
	});
});

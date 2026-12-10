import { expect, test } from "bun:test";

import { cli, createProfile, runCli, withWorkspace } from "../utils.js";

test("CLI lists Firefox profiles and requires a valid profile number", () => {
	withWorkspace((cwd) => {
		createProfile(cwd);
		expect(cli(cwd, "list", "--profile")).toContain("1 Test (default)");
		const named = runCli(cwd, "list", "--profile", "Test");
		expect(named.exitCode).toBe(1);
		expect(named.output).toContain("Use a profile number");
		const missing = runCli(cwd, "list", "--profile", "9");
		expect(missing.exitCode).toBe(1);
		expect(missing.output).toContain("Profile 9 not found");
	});
});

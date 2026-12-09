import { expect, test } from "bun:test";

import { cli, createProfile, runCli, withWorkspace } from "../utils.js";

test("CLI discovers profiles and rejects unknown names", () => {
	withWorkspace((cwd) => {
		createProfile(cwd);
		expect(cli(cwd, "profiles")).toContain("Test (default)");
		const result = runCli(cwd, "list", "--profile", "Missing");
		expect(result.exitCode).toBe(1);
		expect(result.output).toContain('Profile "Missing" not found');
	});
});

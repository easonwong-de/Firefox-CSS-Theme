import { expect, test } from "bun:test";

import { cli, createProfile, withWorkspace } from "../utils.js";

test("CLI manages themes in an isolated Firefox profile", () => {
	withWorkspace((cwd) => {
		createProfile(cwd);
		cli(
			cwd,
			"install",
			"--profile",
			"Test",
			"--css",
			"body { color: red }",
		);
		cli(
			cwd,
			"install",
			"--profile",
			"Test",
			"--append",
			"--content",
			"--css",
			"body { color: blue }",
		);
		const list = () => cli(cwd, "list", "--profile", "Test");
		expect(list()).toContain("custom theme 0 [enabled]");
		expect(list()).toContain("custom theme 1 [enabled]");

		cli(cwd, "disable", "custom theme 0", "--profile", "Test");
		expect(list()).toContain("custom theme 0 [disabled]");
		cli(cwd, "enable", "custom theme 0", "--profile", "Test");
		expect(list()).toContain("custom theme 0 [enabled]");
		expect(cli(cwd, "update", "--profile", "Test")).toContain(
			"No remote themes",
		);

		cli(cwd, "remove", "custom theme 1", "--profile", "Test", "--force");
		expect(list()).toContain("userContent: (none)");
	});
});

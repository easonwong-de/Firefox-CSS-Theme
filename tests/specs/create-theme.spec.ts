import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { cli, withWorkspace } from "../utils.js";

test("CLI creates a theme project in the working directory", () => {
	withWorkspace((cwd) => {
		cli(
			cwd,
			"create",
			"--name",
			"test-theme",
			"--target",
			"both",
			"--force",
		);
		const project = join(cwd, "test-theme");
		expect(
			JSON.parse(readFileSync(join(project, "package.json"), "utf8"))
				.name,
		).toBe("test-theme");
		expect(existsSync(join(project, "userChrome.css"))).toBe(true);
		expect(existsSync(join(project, "userContent.css"))).toBe(true);
	});
});

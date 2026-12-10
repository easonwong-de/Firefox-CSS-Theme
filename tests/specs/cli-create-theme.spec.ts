import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { cli, runCli, withWorkspace } from "../utils.js";

test("CLI creates a theme project in the working directory", () => {
	withWorkspace((cwd) => {
		cli(cwd, "create", "--name", "test-theme", "--target", "both");
		const project = join(cwd, "test-theme");
		expect(
			JSON.parse(readFileSync(join(project, "package.json"), "utf8"))
				.name,
		).toBe("test-theme");
		expect(existsSync(join(project, "userChrome.css"))).toBe(true);
		expect(existsSync(join(project, "userContent.css"))).toBe(true);

		cli(cwd, "create");
		const defaultProject = join(cwd, "my-firefox-theme");
		expect(existsSync(join(defaultProject, "userChrome.css"))).toBe(true);
		expect(existsSync(join(defaultProject, "userContent.css"))).toBe(false);

		const duplicate = runCli(cwd, "create", "--target", "both");
		expect(duplicate.exitCode).toBe(1);
		expect(duplicate.output).toContain(
			"already exists. Choose another --name.",
		);
		expect(existsSync(join(defaultProject, "userContent.css"))).toBe(false);
	});
});

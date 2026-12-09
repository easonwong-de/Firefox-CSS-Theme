import { expect, test } from "bun:test";

import { cli } from "../utils.js";

test("CLI exposes start, preview and install options", () => {
	const cwd = process.cwd();
	const start = cli(cwd, "start", "--help");
	expect(start).toContain("--headless");
	expect(start).toContain("--atbc");
	expect(cli(cwd, "preview", "--help")).toContain("--css");
	expect(cli(cwd, "install", "--help")).toContain("--append");
});

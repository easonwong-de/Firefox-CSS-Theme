import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { addCommand, installCommand } from "../../src/commands/install.js";
import {
	listCommand,
	removeCommand,
	toggleCommand,
} from "../../src/commands/manage.js";
import { preparePreviewProfileDir } from "../../src/commands/preview.js";
import { readMetaManifest } from "../../src/theme-store.js";

const tempRoots: string[] = [];

function setupMockFirefoxHome(): { homeDir: string; profileDir: string } {
	const root = mkdtempSync(path.join(os.tmpdir(), "fct-cmd-test-"));
	tempRoots.push(root);

	const configBase =
		process.platform === "darwin"
			? path.join(root, "Library", "Application Support", "Firefox")
			: process.platform === "win32"
				? path.join(root, "Mozilla", "Firefox")
				: path.join(root, ".mozilla", "firefox");

	const profileDir = path.join(configBase, "Profiles", "test.default");
	mkdirSync(profileDir, { recursive: true });
	writeFileSync(
		path.join(configBase, "profiles.ini"),
		[
			"[Profile0]",
			"Name=default-test",
			"IsRelative=1",
			"Path=Profiles/test.default",
			"Default=1",
			"",
		].join("\n"),
		"utf8",
	);

	return { homeDir: root, profileDir: profileDir };
}

afterEach(() => {
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop()!;
		rmSync(dir, { recursive: true, force: true });
	}
});

describe("Theme Management CLI Commands", () => {
	test("runs install, add, disable, enable, list, and remove on a profile", async () => {
		const { homeDir, profileDir } = setupMockFirefoxHome();
		const homeSpy = spyOn(os, "homedir").mockReturnValue(homeDir);
		const prevAppData = process.env.APPDATA;
		if (process.platform === "win32") process.env.APPDATA = homeDir;

		try {
			await installCommand({
				profileName: "default-test",
				css: "/* base */",
				target: "chrome",
				force: true,
			});

			let manifest = readMetaManifest(profileDir);
			expect(manifest.themes).toHaveLength(1);
			expect(manifest.themes[0].name).toBe("custom theme 0");

			await addCommand({
				profileName: "default-test",
				css: "/* addon */",
				target: "content",
				force: true,
			});

			manifest = readMetaManifest(profileDir);
			expect(manifest.themes).toHaveLength(2);

			await toggleCommand("custom theme 0", false, {
				profileName: "default-test",
				target: "chrome",
			});
			expect(
				existsSync(path.join(profileDir, "chrome", "userChrome.css")),
			).toBe(false);

			await toggleCommand("custom theme 0", true, {
				profileName: "default-test",
				target: "chrome",
			});
			expect(
				readFileSync(
					path.join(profileDir, "chrome", "userChrome.css"),
					"utf8",
				),
			).toContain("custom-theme-0");

			await listCommand({ profileName: "default-test" });

			await removeCommand("2", {
				profileName: "default-test",
				force: true,
			});
			manifest = readMetaManifest(profileDir);
			expect(manifest.themes).toHaveLength(1);
			expect(manifest.themes[0].name).toBe("custom theme 0");

			const previewDir = preparePreviewProfileDir(profileDir);
			try {
				expect(
					existsSync(
						path.join(previewDir, "chrome", "userChrome.css"),
					),
				).toBe(true);
				expect(existsSync(path.join(previewDir, "user.js"))).toBe(true);
			} finally {
				rmSync(previewDir, { recursive: true, force: true });
			}
		} finally {
			homeSpy.mockRestore();
			if (process.platform === "win32") {
				process.env.APPDATA = prevAppData;
			}
		}
	});
});

import { afterEach, describe, expect, test } from "bun:test";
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

import { resolveInlineCssPayload } from "../../src/theme-protocols.js";
import {
	adoptUnmanagedChrome,
	applyThemePayload,
	eraseChromeDir,
	getChromeDir,
	getThemesForTarget,
	inspectChromeDir,
	moveTargetOrder,
	readMetaManifest,
	removeThemeTarget,
	replaceThemePayloadInPlace,
	setTargetEnabled,
} from "../../src/theme-store.js";

const tempDirs: string[] = [];

function createTempProfile(): string {
	const dir = mkdtempSync(path.join(os.tmpdir(), "fct-store-test-"));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop()!;
		rmSync(dir, { recursive: true, force: true });
	}
});

describe("Theme Store & Chrome Metadata", () => {
	test("detects empty, unmanaged, and managed chrome states and adopts unmanaged files as custom theme 0", () => {
		const profileDir = createTempProfile();
		expect(inspectChromeDir(profileDir).state).toBe("empty");

		const chromeDir = getChromeDir(profileDir);
		mkdirSync(path.join(chromeDir, "assets"), { recursive: true });
		writeFileSync(
			path.join(chromeDir, "userChrome.css"),
			'@import "./assets/base.css";\n',
			"utf8",
		);
		writeFileSync(
			path.join(chromeDir, "assets", "base.css"),
			"window { color: red; }\n",
			"utf8",
		);
		writeFileSync(
			path.join(chromeDir, "userContent.css"),
			"body { background: black; }\n",
			"utf8",
		);

		expect(inspectChromeDir(profileDir).state).toBe("unmanaged");

		const manifest = adoptUnmanagedChrome(profileDir);
		expect(inspectChromeDir(profileDir).state).toBe("managed");
		expect(manifest.themes).toHaveLength(1);
		expect(manifest.themes[0].name).toBe("custom theme 0");
		expect(manifest.customCounter).toBe(1);

		const rootChrome = readFileSync(
			path.join(chromeDir, "userChrome.css"),
			"utf8",
		);
		expect(rootChrome).toContain(
			'@import url("./.firefox-css-theme/themes/custom-theme-0/userChrome.css");',
		);
		expect(
			existsSync(
				path.join(
					chromeDir,
					".firefox-css-theme",
					"themes",
					"custom-theme-0",
					"assets",
					"base.css",
				),
			),
		).toBe(true);

		const userJs = readFileSync(path.join(profileDir, "user.js"), "utf8");
		expect(userJs).toContain(
			'user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);',
		);
	});

	test("erases unmanaged chrome directory cleanly", () => {
		const profileDir = createTempProfile();
		const chromeDir = getChromeDir(profileDir);
		mkdirSync(chromeDir, { recursive: true });
		writeFileSync(
			path.join(chromeDir, "userChrome.css"),
			"/* old */",
			"utf8",
		);

		const manifest = eraseChromeDir(profileDir);
		expect(manifest.themes).toHaveLength(0);
		expect(inspectChromeDir(profileDir).state).toBe("managed");
		expect(existsSync(path.join(chromeDir, "userChrome.css"))).toBe(false);
	});

	test("supports install, add, toggle, reorder, update, and per-tab removal", () => {
		const profileDir = createTempProfile();
		const chromeDir = getChromeDir(profileDir);

		const p1 = resolveInlineCssPayload("/* theme 1 */", "chrome");
		const p2 = resolveInlineCssPayload("/* theme 2 */", "chrome");
		const p3 = resolveInlineCssPayload("/* content 1 */", "content");

		try {
			const res1 = applyThemePayload(profileDir, p1, "install");
			expect(res1.entry.name).toBe("custom theme 0");

			const res2 = applyThemePayload(profileDir, p2, "add");
			expect(res2.entry.name).toBe("custom theme 1");

			applyThemePayload(profileDir, p3, "add");

			let manifest = readMetaManifest(profileDir);
			expect(
				getThemesForTarget(manifest, "chrome").map((t) => t.entry.id),
			).toEqual(["custom-theme-0", "custom-theme-1"]);
			expect(
				getThemesForTarget(manifest, "content").map((t) => t.entry.id),
			).toEqual(["custom-theme-2"]);

			manifest = moveTargetOrder(
				profileDir,
				"custom-theme-1",
				"chrome",
				"up",
			);
			expect(
				getThemesForTarget(manifest, "chrome").map((t) => t.entry.id),
			).toEqual(["custom-theme-1", "custom-theme-0"]);

			let rootChrome = readFileSync(
				path.join(chromeDir, "userChrome.css"),
				"utf8",
			);
			const idx1 = rootChrome.indexOf("custom-theme-1");
			const idx0 = rootChrome.indexOf("custom-theme-0");
			expect(idx1).toBeGreaterThan(-1);
			expect(idx0).toBeGreaterThan(idx1);

			manifest = setTargetEnabled(
				profileDir,
				"custom-theme-1",
				"chrome",
				false,
			);
			rootChrome = readFileSync(
				path.join(chromeDir, "userChrome.css"),
				"utf8",
			);
			expect(rootChrome).not.toContain("custom-theme-1");
			expect(rootChrome).toContain("custom-theme-0");

			const updatedPayload = resolveInlineCssPayload(
				"/* updated */",
				"chrome",
			);
			try {
				replaceThemePayloadInPlace(
					profileDir,
					"custom-theme-0",
					updatedPayload,
				);
			} finally {
				updatedPayload.cleanup();
			}
			expect(
				readFileSync(
					path.join(
						chromeDir,
						".firefox-css-theme",
						"themes",
						"custom-theme-0",
						"userChrome.css",
					),
					"utf8",
				),
			).toBe("/* updated */");

			const removed = removeThemeTarget(
				profileDir,
				"custom-theme-1",
				"chrome",
			);
			expect(removed.fullyDeleted).toBe(true);
			expect(
				existsSync(
					path.join(
						chromeDir,
						".firefox-css-theme",
						"themes",
						"custom-theme-1",
					),
				),
			).toBe(false);
		} finally {
			p1.cleanup();
			p2.cleanup();
			p3.cleanup();
		}
	});
});

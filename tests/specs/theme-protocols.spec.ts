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

import {
	classifyThemeInput,
	parseGistSpec,
	parseGitHubSpec,
	parseUserJsPreferences,
	resolveThemeInput,
} from "../../src/theme-protocols.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
	const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop()!;
		rmSync(dir, { recursive: true, force: true });
	}
});

describe("Theme Protocol & Input Resolution", () => {
	test("parses GitHub shorthand, refs, and URLs", () => {
		expect(parseGitHubSpec("user/repo")).toEqual({
			owner: "user",
			repo: "repo",
			ref: undefined,
		});
		expect(parseGitHubSpec("user/repo#dev")).toEqual({
			owner: "user",
			repo: "repo",
			ref: "dev",
		});
		expect(parseGitHubSpec("github:user/repo@v1.2")).toEqual({
			owner: "user",
			repo: "repo",
			ref: "v1.2",
		});
		expect(
			parseGitHubSpec("https://github.com/user/repo/tree/main"),
		).toEqual({ owner: "user", repo: "repo", ref: "main" });
		expect(
			parseGistSpec("https://gist.github.com/user/abcdef123456"),
		).toEqual({ owner: "user", gistId: "abcdef123456" });
	});

	test("classifies inline CSS, local directories, and remote repos", () => {
		const inlineExplicit = classifyThemeInput(
			undefined,
			"/* a */",
			"content",
		);
		expect(inlineExplicit).toEqual({
			kind: "inline",
			css: "/* a */",
			target: "content",
		});

		const inlineHeuristic = classifyThemeInput(
			"#nav-bar { display: none; }",
		);
		expect(inlineHeuristic).toEqual({
			kind: "inline",
			css: "#nav-bar { display: none; }",
			target: "chrome",
		});

		const remote = classifyThemeInput("easonwong-de/my-theme");
		expect(remote).toEqual({
			kind: "remote",
			github: { owner: "easonwong-de", repo: "my-theme", ref: undefined },
		});
	});

	test("parses user_pref statements cleanly", () => {
		const prefs = parseUserJsPreferences(`
			user_pref("svg.context-properties.content.enabled", true);
			user_pref('browser.tabs.inTitlebar', 1);
			user_pref("custom.label", "hello");
		`);
		expect(prefs).toEqual({
			"svg.context-properties.content.enabled": true,
			"browser.tabs.inTitlebar": 1,
			"custom.label": "hello",
		});
	});

	test("resolves ffcss.yaml manifests with variants, assets, and config", async () => {
		const dir = createTempDir("fct-ffcss-");
		mkdirSync(path.join(dir, "styles"), { recursive: true });
		mkdirSync(path.join(dir, "icons"), { recursive: true });
		writeFileSync(
			path.join(dir, "styles", "dark.css"),
			"/* dark variant */",
			"utf8",
		);
		writeFileSync(path.join(dir, "icons", "logo.svg"), "<svg/>", "utf8");
		writeFileSync(
			path.join(dir, "ffcss.yaml"),
			[
				"ffcss: 0",
				"name: fancy-ffcss-theme",
				"config:",
				"  svg.context-properties.content.enabled: true",
				"assets:",
				"  - icons/*",
				"variants:",
				"  dark:",
				"    userChrome: styles/{{ variant }}.css",
				"addons:",
				"  - ATBC",
				"",
			].join("\n"),
			"utf8",
		);

		const payload = await resolveThemeInput({
			source: dir,
			variant: "dark",
		});
		try {
			expect(payload.source.protocol).toBe("ffcss");
			expect(payload.source.variant).toBe("dark");
			expect(payload.name).toBe("fancy-ffcss-theme");
			expect(payload.chromeEntry).toBe("userChrome.css");
			expect(payload.userJsPrefs).toEqual({
				"svg.context-properties.content.enabled": true,
			});
			expect(payload.warnings.length).toBe(1);
			expect(
				existsSync(path.join(payload.stagingDir, "icons", "logo.svg")),
			).toBe(true);
		} finally {
			payload.cleanup();
		}
	});

	test("resolves fxcss chrome/ subdirectory layout and package.json vs raw fallback", async () => {
		const fxcssDir = createTempDir("fct-fxcss-");
		mkdirSync(path.join(fxcssDir, "chrome"), { recursive: true });
		writeFileSync(
			path.join(fxcssDir, "chrome", "userChrome.css"),
			"/* fxcss chrome */",
			"utf8",
		);
		const fxPayload = await resolveThemeInput({ source: fxcssDir });
		try {
			expect(fxPayload.source.protocol).toBe("fxcss");
			expect(fxPayload.name).toBeUndefined();
			expect(fxPayload.chromeEntry).toBe("userChrome.css");
		} finally {
			fxPayload.cleanup();
		}

		const npmThemeDir = createTempDir("fct-npm-");
		writeFileSync(
			path.join(npmThemeDir, "package.json"),
			JSON.stringify({ name: "my-npm-theme" }),
			"utf8",
		);
		writeFileSync(
			path.join(npmThemeDir, "userChrome.css"),
			"window { opacity: 1; }\n",
			"utf8",
		);
		const npmPayload = await resolveThemeInput({ source: npmThemeDir });
		try {
			expect(npmPayload.source.protocol).toBe("firefox-css-theme");
			expect(npmPayload.name).toBe("my-npm-theme");
			expect(
				readFileSync(
					path.join(npmPayload.stagingDir, "userChrome.css"),
					"utf8",
				),
			).toContain("opacity: 1");
		} finally {
			npmPayload.cleanup();
		}
	});
});

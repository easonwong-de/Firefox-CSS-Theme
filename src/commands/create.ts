import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { intro, log, outro, select, text } from "@clack/prompts";

import {
	canPrompt,
	confirmDestructiveAction,
	promptValue,
} from "../lib/prompts.js";
import { stylesheetNames, styleTargets } from "../lib/stylesheets.js";
import type { CreateCommandOptions, ThemeTarget } from "../types.js";

const templateDir = fileURLToPath(new URL("../../templates", import.meta.url));

function validateThemeName(value?: string): string | undefined {
	const name = value?.trim() ?? "";
	if (!name) return "Theme name cannot be empty.";
	if (name !== "." && !/^[a-zA-Z0-9@._-]+$/.test(name)) {
		return "Theme names may contain only letters, numbers, hyphens, underscores, dots, and @.";
	}
}

/** Detects the package manager runtime invoked by the user. */
function detectPackageManager(): "bun" | "pnpm" | "yarn" | "npm" {
	const userAgent = process.env.npm_config_user_agent;
	if (userAgent?.startsWith("bun")) return "bun";
	if (userAgent?.startsWith("pnpm")) return "pnpm";
	if (userAgent?.startsWith("yarn")) return "yarn";
	if (userAgent?.startsWith("npm")) return "npm";
	if (
		typeof (process.versions as Record<string, string | undefined>).bun ===
		"string"
	) {
		return "bun";
	}
	return "npm";
}

/** Scaffolds a starter stylesheet template file on disk. */
function createStylesheetFile(targetDir: string, filename: string): void {
	const resolvedPath = path.resolve(targetDir, filename);
	const parentDir = path.dirname(resolvedPath);
	if (!existsSync(parentDir)) {
		mkdirSync(parentDir, { recursive: true });
	}
	const templateContent = readFileSync(
		path.join(templateDir, filename),
		"utf8",
	);
	writeFileSync(resolvedPath, templateContent, "utf8");
}

/** Scaffolds a new Firefox CSS theme project. */
export async function createCommand(
	options: CreateCommandOptions = {},
): Promise<void> {
	const isInteractive = canPrompt(options.interactive);
	if (isInteractive) intro("firefox-css-theme create");

	let chosenThemeName = options.name?.trim();
	if (options.name !== undefined) {
		const error = validateThemeName(chosenThemeName);
		if (error) throw new Error(error);
	} else if (isInteractive) {
		const themeNameInput = await text({
			message: "What is your theme name?",
			placeholder: "my-firefox-theme",
			defaultValue: "my-firefox-theme",
			validate: validateThemeName,
		});
		chosenThemeName = promptValue(themeNameInput).trim();
	}
	if (!chosenThemeName) chosenThemeName = "my-firefox-theme";

	const isCurrentDir = chosenThemeName === ".";
	const projectDir = isCurrentDir
		? process.cwd()
		: path.resolve(process.cwd(), chosenThemeName);
	const pkgName = isCurrentDir ? path.basename(projectDir) : chosenThemeName;

	let chosenTarget = options.target;
	if (!chosenTarget && isInteractive) {
		const stylesheetChoice = await select<ThemeTarget>({
			message: "Which stylesheet(s) would you like to include?",
			options: [
				{
					value: "chrome",
					label: "userChrome only",
					hint: "Customise Firefox browser interface",
				},
				{
					value: "content",
					label: "userContent only",
					hint: "Customise web and internal pages",
				},
				{
					value: "both",
					label: "both",
					hint: "Customise browser chrome and web content",
				},
			],
			initialValue: "chrome",
		});
		chosenTarget = promptValue(stylesheetChoice);
	}
	if (!chosenTarget) chosenTarget = "chrome";

	if (existsSync(projectDir)) {
		const existingEntries = readdirSync(projectDir);
		if (existingEntries.length > 0) {
			await confirmDestructiveAction(
				"The destination directory contains files. Overwrite existing project files?",
				isInteractive,
				options.force,
			);
		}
	} else {
		mkdirSync(projectDir, { recursive: true });
	}

	const pkgJsonTemplate = readFileSync(
		path.join(templateDir, "package.json"),
		"utf8",
	);
	const generatedPkgJson = pkgJsonTemplate.replace("{{NAME}}", pkgName);

	const gitignoreTemplate = readFileSync(
		path.join(templateDir, "gitignore"),
		"utf8",
	);

	const readmeTemplate = readFileSync(
		path.join(templateDir, "README.md"),
		"utf8",
	);
	const generatedReadme = readmeTemplate.replace("{{NAME}}", pkgName);

	writeFileSync(
		path.join(projectDir, "package.json"),
		generatedPkgJson,
		"utf8",
	);
	writeFileSync(
		path.join(projectDir, ".gitignore"),
		gitignoreTemplate,
		"utf8",
	);
	writeFileSync(path.join(projectDir, "README.md"), generatedReadme, "utf8");

	for (const target of styleTargets) {
		if (chosenTarget === "both" || chosenTarget === target) {
			const filename = stylesheetNames[target];
			createStylesheetFile(projectDir, filename);
		}
	}

	if (isInteractive) {
		const pkgManager = detectPackageManager();
		const installCmd =
			pkgManager === "yarn" ? "yarn" : `${pkgManager} install`;
		const startCmd =
			pkgManager === "npm" ? "npm run start" : `${pkgManager} start`;
		const nextSteps = isCurrentDir
			? `${installCmd}\n  ${startCmd}`
			: `cd ${chosenThemeName}\n  ${installCmd}\n  ${startCmd}`;
		outro(
			`Scaffolded ${pkgName} successfully.\n\nNext steps:\n  ${nextSteps}`,
		);
		return;
	}

	log.success(`Scaffolded ${pkgName} successfully in ${projectDir}`);
}

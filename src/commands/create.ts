import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { log } from "@clack/prompts";

import { stylesheetNames, styleTargets } from "../lib/stylesheets.js";
import type { CreateCommandOptions } from "../types.js";

const templateDir = fileURLToPath(new URL("../../templates", import.meta.url));

/** Scaffolds a new Firefox CSS theme project. */
export async function createCommand(
	options: CreateCommandOptions = {},
): Promise<void> {
	const name = options.name?.trim() ?? "my-firefox-theme";
	if (!name) throw new Error("Theme name cannot be empty.");
	if (name === ".." || !/^[a-zA-Z0-9@._-]+$/.test(name)) {
		throw new Error(
			"Use a theme name with letters, numbers, hyphens, underscores, dots, or @.",
		);
	}

	const projectDir = path.resolve(name);
	const pkgName = name === "." ? path.basename(projectDir) : name;
	const target = options.target ?? "chrome";
	const files = [
		"package.json",
		".gitignore",
		"README.md",
		...styleTargets
			.filter((style) => target === "both" || target === style)
			.map((style) => stylesheetNames[style]),
	];
	const conflict = files.find((file) =>
		lstatSync(path.join(projectDir, file), { throwIfNoEntry: false }),
	);
	if (conflict) {
		throw new Error(
			`"${path.join(projectDir, conflict)}" already exists. Choose another --name.`,
		);
	}

	const templates = files.map((file) => {
		const template = file === ".gitignore" ? "gitignore" : file;
		const contents = readFileSync(path.join(templateDir, template), "utf8");
		return file === "package.json" || file === "README.md"
			? contents.replace("{{NAME}}", () => pkgName)
			: contents;
	});

	mkdirSync(projectDir, { recursive: true });
	for (const [index, file] of files.entries()) {
		writeFileSync(path.join(projectDir, file), templates[index], {
			flag: "wx",
		});
	}
	log.success(`Scaffolded ${pkgName} successfully in ${projectDir}`);
}

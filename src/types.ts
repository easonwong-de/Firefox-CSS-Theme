import type { styleTargets } from "./lib/stylesheets.js";

export interface UiElementDetails {
	attributes: Record<string, string>;
	childCount: number;
	className: string;
	id: string;
	tagName: string;
	textContent: string;
}

export interface UiNodeHierarchy {
	attributes: Record<string, string>;
	children: UiNodeHierarchy[];
	className: string;
	id: string;
	tagName: string;
}

export type ToolbarCustomisationAction = "enter" | "exit";

export interface ToolbarCustomisationResult {
	isCustomising: boolean;
	success: boolean;
}

export interface StyleInjectionResult {
	id: string;
	success: boolean;
}

export interface StyleRemovalResult {
	id: string;
	removed: boolean;
}

export interface ScreenshotResult {
	base64Image: string;
	format: string;
}

export interface BrowserToolboxResult {
	success: boolean;
}

export interface FirefoxCustomiseMode {
	enter(): void;
	exit(): void;
	visible?: boolean;
}

export interface FirefoxCommandElement extends HTMLElement {
	doCommand(): void;
}

export interface BrowserToolboxLauncherModule {
	BrowserToolboxLauncher: { init(): void };
}

export interface ProfileInfo {
	isDefault: boolean;
	isRelative: boolean;
	name: string;
	path: string;
}

export type StyleTarget = (typeof styleTargets)[number];

export interface InjectedStyleDetails {
	id: string;
	length: number;
	srcPath?: string;
	target: StyleTarget;
}

export interface CssCompilationResult {
	css: string;
	importedFiles: string[];
}

export type ThemeTarget = "both" | StyleTarget;

export type CreateStylesheetTarget = ThemeTarget;

export interface CreateCommandOptions {
	name?: string;
	target?: CreateStylesheetTarget;
}

export interface StartCommandOptions {
	binaryPath?: string;
	profileName?: string;
	headless?: boolean;
	atbc?: boolean;
	toolbox?: boolean;
	watch?: boolean;
}

export type ThemeSourceType = "remote" | "local" | "inline" | "adopted";

export type ThemeProtocol = "ffcss" | "fxcss" | "firefox-css-theme" | "raw";

export type UserJsPrefValue = boolean | number | string;

export interface ThemeSourceInfo {
	type: ThemeSourceType;
	protocol: ThemeProtocol;
	repo?: string;
	repoUrl?: string;
	ref?: string;
	commit?: string;
	remoteUpdatedAt?: string;
	targetSelection?: "fixed" | "shared";
	variant?: string;
	localPath?: string;
	packageName?: string;
}

export interface TargetBinding {
	enabled: boolean;
	entryFile: string;
	order: number;
}

export interface InstalledThemeEntry {
	id: string;
	name: string;
	source: ThemeSourceInfo;
	installedAt: string;
	updatedAt: string;
	userJsPrefs?: Record<string, UserJsPrefValue>;
	targets: { chrome?: TargetBinding; content?: TargetBinding };
}

export interface ThemeMetaManifest {
	version: 1;
	customCounter: number;
	themes: InstalledThemeEntry[];
}

export type ChromeDirState = "empty" | "managed" | "unmanaged";

export interface ResolvedThemePayload {
	name?: string;
	source: ThemeSourceInfo;
	stagingDir: string;
	chromeEntry?: string;
	contentEntry?: string;
	userJsPrefs?: Record<string, UserJsPrefValue>;
	warnings: string[];
	/** Removes temporary files created while staging this theme. */
	cleanup: () => void;
}

export interface ThemeInputOptions {
	source?: string;
	css?: string;
	target?: ThemeTarget;
	variant?: string;
}

export type UnmanagedChromeAction = "backup" | "store" | "purge";

export interface ProfileCommandOptions {
	profileName?: string;
	unmanaged?: UnmanagedChromeAction;
}

export interface InstallCommandOptions
	extends ThemeInputOptions, ProfileCommandOptions {
	overwrite?: boolean;
	delete?: boolean;
}

export interface PreviewCommandOptions
	extends ThemeInputOptions, ProfileCommandOptions {
	binaryPath?: string;
	setup?: boolean;
}

export interface ListCommandOptions extends ProfileCommandOptions {
	target?: StyleTarget;
}

export interface RemoveCommandOptions extends ListCommandOptions {
	delete?: boolean;
}

export type ThemeRemoval = "backup" | "delete";

export type UpdateCommandOptions = ListCommandOptions;

export type ToggleCommandOptions = ListCommandOptions;

export interface McpCommandOptions {
	binaryPath?: string;
	profileName?: string;
}

declare global {
	interface Window {
		gCustomizeMode?: FirefoxCustomiseMode;
	}

	const ChromeUtils: {
		importESModule<T = Record<string, unknown>>(uri: string): T;
	};

	const Services: {
		io: { newURI(uri: string): any };
		styleSheetService: {
			AGENT_SHEET: number;
			AUTHOR_SHEET: number;
			USER_SHEET: number;
			loadAndRegisterSheet(uri: any, type: number): void;
			sheetRegistered(uri: any, type: number): boolean;
			unregisterSheet(uri: any, type: number): void;
		};
	};
}

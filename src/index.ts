export * from "./types.js";
export { FirefoxManager, firefoxManager } from "./lib/firefox.js";
export { compileCssFile, compileCssString } from "./lib/stylesheets.js";
export {
	ROOT_USER_CHROME_ID,
	ROOT_USER_CONTENT_ID,
	StyleRegistry,
	styleRegistry,
} from "./lib/registry.js";
export {
	getConfigDir,
	listProfiles,
	getProfileDir,
	selectProfile,
	type SelectProfileOptions,
} from "./lib/profiles.js";
export { FileWatcher, fileWatcher } from "./lib/watcher.js";
export { createCommand } from "./commands/create.js";
export {
	ATBC_ADDON_ID,
	ATBC_DOWNLOAD_URL,
	installAtbcAddon,
	startCommand,
} from "./commands/start.js";
export { installCommand } from "./commands/install.js";
export {
	listCommand,
	manageCommand,
	moveCommand,
	removeCommand,
	infoCommand,
	toggleCommand,
	updateCommand,
} from "./commands/manage.js";
export {
	preparePreviewProfileDir,
	previewCommand,
} from "./commands/preview.js";
export { profilesCommand } from "./commands/profiles.js";
export { startMcpServer } from "./commands/mcp.js";
export { startTui } from "./tui/App.js";
export * from "./theme-store.js";
export * from "./theme-protocols.js";

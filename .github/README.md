# Firefox CSS Theme

[![npm version](https://img.shields.io/npm/v/firefox-css-theme)](https://www.npmjs.com/package/firefox-css-theme)
[![Test](https://github.com/easonwong-de/Firefox-CSS-Theme/actions/workflows/test.yml/badge.svg)](https://github.com/easonwong-de/Firefox-CSS-Theme/actions/workflows/test.yml)

A toolkit for installing, managing, and live-debugging Firefox CSS themes. An MCP server is also available for agentic DOM inspection and live styling.

## Getting Started

> [!TIP]
> Requires [Node.js](https://nodejs.org/).

### For Theme Users

Use the interactive TUI to manage your Firefox CSS themes:

```bash
npx firefox-css-theme
```

Or install a theme directly from the command line:

```bash
npx firefox-css-theme install                                  # Install from current directory
npx firefox-css-theme install owner/repo                       # Install from GitHub
npx firefox-css-theme install ./path/to/theme                  # Install from local path
npx firefox-css-theme install https://gist.github.com/owner/id # Install from GitHub Gist
npx firefox-css-theme install --css "#TabsToolbar { ... }"     # Install from CSS string
```

For individual tasks, run a command directly:

```bash
npx firefox-css-theme add owner/patch    # Apply a patch on top of installed themes
npx firefox-css-theme preview owner/repo # Preview a theme in a temporary profile
npx firefox-css-theme update             # Update all remote themes
npx firefox-css-theme list               # List installed themes
npx firefox-css-theme remove [number]    # Remove an installed theme
```

### For Theme Authors

Create a theme project, then launch Firefox with live CSS hot-reloading:

```bash
npx firefox-css-theme create
npx firefox-css-theme start
```

> [!NOTE]
> Entry files (`userChrome.css` and/or `userContent.css`) live at the root of the project directory.

## MCP Server Usage

Connect your MCP client to Firefox to inspect the browser UI, inject styles, and take screenshots.

![MCP Usage Example - Customising Close Tab Button](../assets/image.jpg)

Add the server to Claude Code or Codex:

```bash
# Claude Code
claude mcp add firefox-css-theme -- npx -y firefox-css-theme mcp

# Codex
codex mcp add firefox-css-theme -- npx -y firefox-css-theme mcp
```

Or add it to your MCP client config:

```json
{
	"mcpServers": {
		"firefox-css-theme": {
			"command": "npx",
			"args": ["-y", "firefox-css-theme", "mcp"]
		}
	}
}
```

## CLI Reference

Run `npx firefox-css-theme <command> --help` for options.

| Command                              | Description                                         |
| ------------------------------------ | --------------------------------------------------- |
| `firefox-css-theme`                  | Open the interactive theme manager TUI              |
| `firefox-css-theme install [source]` | Install a theme into a profile (replaces existing)  |
| `firefox-css-theme add [source]`     | Apply a patch on top of installed themes            |
| `firefox-css-theme preview [source]` | Preview a theme in a temporary Firefox profile      |
| `firefox-css-theme list`             | List installed themes in a profile                  |
| `firefox-css-theme remove [theme]`   | Remove an installed theme by number, name, or ID    |
| `firefox-css-theme update [theme]`   | Update remote GitHub themes                         |
| `firefox-css-theme enable [theme]`   | Enable a theme                                      |
| `firefox-css-theme disable [theme]`  | Disable a theme                                     |
| `firefox-css-theme profiles`         | List detected Firefox profiles                      |
| `firefox-css-theme create`           | Scaffold a new Firefox CSS theme project            |
| `firefox-css-theme start`            | Launch Firefox with live bundling and hot-reloading |
| `firefox-css-theme mcp`              | Start the Model Context Protocol (MCP) server       |

# Firefox CSS Theme

[![npm version](https://img.shields.io/npm/v/firefox-css-theme)](https://www.npmjs.com/package/firefox-css-theme)
[![Test](https://github.com/easonwong-de/Firefox-CSS-Theme/actions/workflows/test.yml/badge.svg)](https://github.com/easonwong-de/Firefox-CSS-Theme/actions/workflows/test.yml)

A toolkit for installing, managing, and live-debugging Firefox CSS themes. An MCP server is also available for agentic DOM inspection and live styling.

## Getting Started

> [!TIP]
> Requires [Node.js](https://nodejs.org/) 22.12 or later.

### For Theme Users

Use the interactive TUI to manage your Firefox CSS themes:

```bash
npx firefox-css-theme
```

Run subcommands directly for individual tasks or scripts. They use flags and
defaults without prompting. Missing or invalid input produces a short error and
a non-zero exit status. Running without a subcommand opens the TUI in a terminal
and prints help when a terminal is unavailable.

```bash
npx firefox-css-theme install --profile 1 --github owner/repo
npx firefox-css-theme preview --github owner/repo
npx firefox-css-theme update --profile 1
npx firefox-css-theme list --profile 1
npx firefox-css-theme remove 1 --profile 1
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

![MCP Usage Example - Customising Close Tab Button](assets/image.jpg)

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

> [!TIP]
> Find profile numbers with `list` and theme numbers with `list --profile <number>`.

### Global options

Use these flags with any subcommand.

| Option                 | Description                                                                                                                   | Default  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------- |
| `-v, --version`        | Show the version number                                                                                                       | off      |
| `--unmanaged <action>` | `backup` moves unmanaged chrome files to a backup, `store` keeps them as a custom theme, and `purge` permanently deletes them | `backup` |
| `-h, --help`           | Show help                                                                                                                     | off      |

### INSTALL

Install a theme alongside existing themes in a Firefox profile.

```
install --profile <number>
        [--local [path] | --github <owner/repo> | --url <url> | --css <css>]
        [--target both|chrome|content]
        [--variant <name>]
        [--overwrite [--delete]]
```

| Option                   | Description                                                   | Default           |
| ------------------------ | ------------------------------------------------------------- | ----------------- |
| `-p, --profile <number>` | Profile number from `list`                                    | required          |
| `--local [path]`         | Local CSS file or theme directory                             | current directory |
| `--github <owner/repo>`  | GitHub repository                                             |                   |
| `--url <url>`            | Theme URL                                                     |                   |
| `--css <css>`            | CSS snippet                                                   |                   |
| `-t, --target <target>`  | `chrome` for userChrome, `content` for userContent, or `both` | `both`            |
| `--variant <name>`       | Select an ffcss variant                                       | first declared    |
| `--overwrite`            | Replace installed themes and back up the old setup            | off               |
| `--delete`               | Permanently delete replaced themes. Requires `--overwrite`    | off               |

```bash
npx firefox-css-theme install --profile 1 --github owner/repo
npx firefox-css-theme install --profile 1 --local ./my-theme --target content
```

### PREVIEW

Preview a theme or profile in a temporary Firefox window.

```
preview (--profile <number> | --local [path] | --github <owner/repo> | --url <url> | --css <css>)
        [--target both|chrome|content]
        [--variant <name>]
        [--binary <path>]
```

| Option                   | Description                                                            | Default                         |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------------- |
| `-p, --profile <number>` | Preview a profile's setup                                              | required without a theme source |
| `--local [path]`         | Local CSS file or directory. Bare `--local` uses the current directory |                                 |
| `--github <owner/repo>`  | GitHub repository                                                      |                                 |
| `--url <url>`            | Theme URL                                                              |                                 |
| `--css <css>`            | CSS snippet                                                            |                                 |
| `-t, --target <target>`  | Preview userChrome, userContent, or both                               | `both`                          |
| `--variant <name>`       | Select an ffcss variant                                                | first declared                  |
| `-b, --binary <path>`    | Firefox executable (auto-detected if omitted)                          |                                 |

```bash
npx firefox-css-theme preview --profile 1
npx firefox-css-theme preview --github owner/repo
```

### MANAGE

Move, enable or disable a theme in userChrome or userContent.

```
manage <theme> --profile <number> (--up | --down | --enable | --disable)
```

| Option                   | Description                                 | Default  |
| ------------------------ | ------------------------------------------- | -------- |
| `<theme>`                | Theme number from `list --profile <number>` | required |
| `-p, --profile <number>` | Profile number from `list`                  | required |
| `--up`                   | Move the theme up                           | off      |
| `--down`                 | Move the theme down                         | off      |
| `--enable`               | Enable the theme                            | off      |
| `--disable`              | Disable the theme                           | off      |

```bash
npx firefox-css-theme manage 2 --profile 1 --up
npx firefox-css-theme manage 1 --profile 1 --disable
```

### REMOVE

Remove a theme from userChrome or userContent. Aliases are `rm` and `uninstall`.

```
remove <theme> --profile <number> [--delete]
```

| Option                   | Description                                                                | Default  |
| ------------------------ | -------------------------------------------------------------------------- | -------- |
| `<theme>`                | Theme number from `list --profile <number>`                                | required |
| `-p, --profile <number>` | Profile number from `list`                                                 | required |
| `--delete`               | Permanently delete theme files once absent from userChrome and userContent | off      |

```bash
npx firefox-css-theme remove 1 --profile 1
npx firefox-css-theme remove 2 --profile 1 --delete
```

### LIST

List Firefox profiles. Use `--profile` to list themes in a profile. The alias is `ls`.

```
list [--profile <number> [--target chrome|content]]
```

| Option                   | Description                                               | Default |
| ------------------------ | --------------------------------------------------------- | ------- |
| `-p, --profile <number>` | List themes in the numbered profile                       |         |
| `-t, --target <target>`  | Show userChrome or userContent. Theme numbers stay shared |         |

```bash
npx firefox-css-theme list
npx firefox-css-theme list --profile 1
```

### INFO

Show an installed theme’s details or open its source.

```
info <theme> --profile <number> [--open]
```

| Option                   | Description                                 | Default  |
| ------------------------ | ------------------------------------------- | -------- |
| `<theme>`                | Theme number from `list --profile <number>` | required |
| `-p, --profile <number>` | Profile number from `list`                  | required |
| `--open`                 | Open the theme source                       | off      |

```bash
npx firefox-css-theme info 1 --profile 1
npx firefox-css-theme info 1 --profile 1 --open
```

### UPDATE

Update one remote theme or all remote themes.

```
update [theme] --profile <number>
```

| Option                   | Description                                 | Default           |
| ------------------------ | ------------------------------------------- | ----------------- |
| `[theme]`                | Theme number from `list --profile <number>` | all remote themes |
| `-p, --profile <number>` | Profile number from `list`                  | required          |

```bash
npx firefox-css-theme update --profile 1
npx firefox-css-theme update 1 --profile 1
```

### CREATE

Create a starter Firefox CSS theme project.

```
create [--name <name>] [--target chrome|content|both]
```

| Option                  | Description                                   | Default            |
| ----------------------- | --------------------------------------------- | ------------------ |
| `-n, --name <name>`     | Theme name. Use `.` for the current directory | `my-firefox-theme` |
| `-t, --target <target>` | `chrome`, `content`, or `both`                | `chrome`           |

```bash
npx firefox-css-theme create
npx firefox-css-theme create --name "Quiet" --target both
```

### START

Launch Firefox with live CSS reloading.

```
start [--profile <number|temporary>] [--binary <path>] [--headless] [--atbc] [--no-toolbox] [--no-watch]
```

| Option                    | Description                                                 | Default     |
| ------------------------- | ----------------------------------------------------------- | ----------- |
| `-p, --profile <profile>` | Profile number from `list` or `temporary`                   | `temporary` |
| `-b, --binary <path>`     | Firefox executable (auto-detected if omitted)               |             |
| `--headless`              | Run Firefox without a window                                | off         |
| `--atbc`                  | Enable Adaptive Tab Bar Colour                              | off         |
| `--no-toolbox`            | Disable the Browser Toolbox. Headless mode also disables it | off         |
| `--no-watch`              | Disable file watching                                       | off         |

```bash
npx firefox-css-theme start --profile 1
npx firefox-css-theme start --headless
```

### MCP

Start the MCP server for browser inspection and live styling.

```
mcp [--profile <number|temporary>] [--binary <path>]
```

| Option                    | Description                                   | Default     |
| ------------------------- | --------------------------------------------- | ----------- |
| `-p, --profile <profile>` | Profile number from `list` or `temporary`     | `temporary` |
| `-b, --binary <path>`     | Firefox executable (auto-detected if omitted) |             |

```bash
npx firefox-css-theme mcp
npx firefox-css-theme mcp --profile 1
```

#### MCP tools

| Tool                        | Description                                                            |
| --------------------------- | ---------------------------------------------------------------------- |
| `launch_browser`            | Launch Firefox with browser UI debugging enabled.                      |
| `close_browser`             | Close the running Firefox instance.                                    |
| `customize_toolbar`         | Enter or exit Firefox’s toolbar customisation mode.                    |
| `get_ui_tree`               | Return the DOM tree rooted at a selected Firefox UI element.           |
| `query_ui_elements`         | Find Firefox UI elements that match a CSS selector.                    |
| `get_computed_styles`       | Read computed CSS property values for a Firefox UI element.            |
| `inject_theme_css`          | Inject or replace a live stylesheet in the browser UI or page content. |
| `remove_theme_css`          | Remove an injected stylesheet by ID.                                   |
| `list_theme_css`            | List injected stylesheets for the requested target.                    |
| `take_ui_screenshot`        | Capture a PNG of the Firefox UI window or a selected UI element.       |
| `execute_chrome_javascript` | Run privileged JavaScript in the Firefox browser UI context.           |

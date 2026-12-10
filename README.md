# Firefox CSS Theme

[![npm version](https://img.shields.io/npm/v/firefox-css-theme)](https://www.npmjs.com/package/firefox-css-theme)
[![Test](https://github.com/easonwong-de/Firefox-CSS-Theme/actions/workflows/test.yml/badge.svg)](https://github.com/easonwong-de/Firefox-CSS-Theme/actions/workflows/test.yml)

A toolkit for installing, managing, and building Firefox CSS themes. An MCP server is also available for agentic DOM inspection and live styling.

## Getting Started

> [!TIP]
> Requires [Node.js](https://nodejs.org/) 22.12 or later.

### For Theme Users

Use the interactive TUI to manage your Firefox CSS themes:

```bash
npx firefox-css-theme
```

You can also run these commands directly.

```bash
npx firefox-css-theme list --profile 1
npx firefox-css-theme install --profile 1 --github owner/repo
npx firefox-css-theme preview --github owner/repo
npx firefox-css-theme update --profile 1
npx firefox-css-theme remove --profile 1 --theme 1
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

<!-- prettier-ignore -->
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

### Global options

Use these flags with any subcommand.

| Option                 | Description                                                                                                                                                  | Default |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| `-v, --version`        | Show the version number                                                                                                                                      | off     |
| `-h, --help`           | Show help                                                                                                                                                    | off     |
| `--unmanaged <action>` | `error` stops when unmanaged chrome files exist, `backup` moves them to a backup, `store` keeps them as a custom theme, and `purge` permanently deletes them | `error` |

### LIST

Alias: `ls`

List Firefox profiles. Use `--profile` to list themes in a profile.

```
list [--profile <number> [--target both|chrome|content]]
```

| Option                   | Description                                                      | Default |
| ------------------------ | ---------------------------------------------------------------- | ------- |
| `-p, --profile <number>` | List themes in the numbered profile                              |         |
| `--target <target>`      | Show both, userChrome, or userContent. Theme numbers stay shared | `both`  |

```bash
npx firefox-css-theme list
npx firefox-css-theme list --profile 1
```

### INFO

Alias: `show`

Show an installed theme’s details or open its source.

```
info --profile <number> --theme <number> [--open]
```

| Option                   | Description                                 | Default  |
| ------------------------ | ------------------------------------------- | -------- |
| `-p, --profile <number>` | Profile number from `list`                  | required |
| `-t, --theme <number>`   | Theme number from `list --profile <number>` | required |
| `-o, --open`             | Open the theme source                       | off      |

```bash
npx firefox-css-theme info --profile 1 --theme 1
npx firefox-css-theme info --profile 1 --theme 1 --open
```

### INSTALL

Aliases: `i`, `add`

Install a theme.

```
install --profile <number>
        [--github <owner/repo> | --url <url> | --local [path] | --css <css>]
        [--target both|chrome|content]
        [--variant <name>]
        [--overwrite [--delete]]
```

| Option                      | Description                                                   | Default           |
| --------------------------- | ------------------------------------------------------------- | ----------------- |
| `-p, --profile <number>`    | Profile number from `list`                                    | required          |
| `-g, --github <owner/repo>` | GitHub repository                                             |                   |
| `-u, --url <url>`           | Theme URL                                                     |                   |
| `-l, --local [path]`        | Local CSS file or theme directory                             | current directory |
| `-c, --css <css>`           | CSS snippet                                                   |                   |
| `--target <target>`         | `both`, `chrome` for userChrome, or `content` for userContent | `both`            |
| `--variant <name>`          | Select an ffcss variant                                       | first declared    |
| `--overwrite`               | Replace installed themes and back up the old setup            | off               |
| `--delete`                  | Permanently delete replaced themes. Requires `--overwrite`    | off               |

```bash
npx firefox-css-theme install --profile 1 --github owner/repo
npx firefox-css-theme install --profile 1 --local ./my-theme --target content
```

### PREVIEW

Preview a theme or profile in a temporary Firefox window.

```
preview [--profile <number>]
        [--github <owner/repo> | --url <url> | --local [path] | --css <css>]
        [--target both|chrome|content]
        [--variant <name>]
        [--binary <path>]
        [--atbc]
```

| Option                      | Description                                                            | Default                         |
| --------------------------- | ---------------------------------------------------------------------- | ------------------------------- |
| `-p, --profile <number>`    | Append the theme to a profile's setup                                  | required without a theme source |
| `-g, --github <owner/repo>` | GitHub repository                                                      |                                 |
| `-u, --url <url>`           | Theme URL                                                              |                                 |
| `-l, --local [path]`        | Local CSS file or directory. Bare `--local` uses the current directory |                                 |
| `-c, --css <css>`           | CSS snippet                                                            |                                 |
| `--target <target>`         | Preview both, userChrome, or userContent                               | `both`                          |
| `--variant <name>`          | Select an ffcss variant                                                | first declared                  |
| `-b, --binary <path>`       | Firefox executable (auto-detected if omitted)                          |                                 |
| `--atbc`                    | Preview with Adaptive Tab Bar Colour                                   | off                             |

```bash
npx firefox-css-theme preview --profile 1
npx firefox-css-theme preview --github owner/repo
npx firefox-css-theme preview --profile 1 --github owner/repo --atbc
```

### UPDATE

Aliases: `up`, `upgrade`

Update one remote theme or all remote themes.

```
update --profile <number> [--theme <number>]
```

| Option                   | Description                                 | Default           |
| ------------------------ | ------------------------------------------- | ----------------- |
| `-p, --profile <number>` | Profile number from `list`                  | required          |
| `-t, --theme <number>`   | Theme number from `list --profile <number>` | all remote themes |

```bash
npx firefox-css-theme update --profile 1
npx firefox-css-theme update --profile 1 --theme 1
```

### MANAGE

Move, enable, disable or rename a theme in userChrome or userContent.

```
manage --profile <number> --theme <number> (--up | --down | --enable | --disable | --rename <name>)
```

| Option                   | Description                                 | Default  |
| ------------------------ | ------------------------------------------- | -------- |
| `-p, --profile <number>` | Profile number from `list`                  | required |
| `-t, --theme <number>`   | Theme number from `list --profile <number>` | required |
| `--up`                   | Move the theme up                           | off      |
| `--down`                 | Move the theme down                         | off      |
| `--enable`               | Enable the theme                            | off      |
| `--disable`              | Disable the theme                           | off      |
| `-r, --rename <name>`    | Rename a custom or local theme              |          |

```bash
npx firefox-css-theme manage --profile 1 --theme 2 --up
npx firefox-css-theme manage --profile 1 --theme 1 --disable
npx firefox-css-theme manage --profile 1 --theme 1 --rename "My theme"
```

### REMOVE

Aliases: `rm`, `uninstall`

Remove a theme from userChrome or userContent.

```
remove --profile <number> --theme <number> [--delete]
```

| Option                   | Description                                                                | Default  |
| ------------------------ | -------------------------------------------------------------------------- | -------- |
| `-p, --profile <number>` | Profile number from `list`                                                 | required |
| `-t, --theme <number>`   | Theme number from `list --profile <number>`                                | required |
| `--delete`               | Permanently delete theme files once absent from userChrome and userContent | off      |

```bash
npx firefox-css-theme remove --profile 1 --theme 1
npx firefox-css-theme remove --profile 1 --theme 2 --delete
```

### CREATE

Aliases: `new`, `init`

Create a starter Firefox CSS theme project.

```
create [--name <name>] [--target both|chrome|content]
```

| Option              | Description                                   | Default            |
| ------------------- | --------------------------------------------- | ------------------ |
| `-n, --name <name>` | Theme name. Use `.` for the current directory | `my-firefox-theme` |
| `--target <target>` | `both`, `chrome`, or `content`                | `chrome`           |

```bash
npx firefox-css-theme create
npx firefox-css-theme create --name "cool-css-theme" --target both
```

### START

Launch Firefox with live CSS reloading.

```
start [--profile <number>] [--binary <path>] [--headless] [--atbc] [--no-toolbox] [--no-watch]
```

| Option                   | Description                                                 | Default           |
| ------------------------ | ----------------------------------------------------------- | ----------------- |
| `-p, --profile <number>` | Profile number from `list`                                  | temporary profile |
| `-b, --binary <path>`    | Firefox executable (auto-detected if omitted)               |                   |
| `--headless`             | Run Firefox without a window                                | off               |
| `--atbc`                 | Enable Adaptive Tab Bar Colour                              | off               |
| `--no-toolbox`           | Disable the Browser Toolbox. Headless mode also disables it | off               |
| `--no-watch`             | Disable file watching                                       | off               |

```bash
npx firefox-css-theme start --profile 1
npx firefox-css-theme start --headless
```

### MCP

Start the MCP server for browser inspection and live styling.

```
mcp [--profile <number>] [--binary <path>]
```

| Option                   | Description                                   | Default           |
| ------------------------ | --------------------------------------------- | ----------------- |
| `-p, --profile <number>` | Profile number from `list`                    | temporary profile |
| `-b, --binary <path>`    | Firefox executable (auto-detected if omitted) |                   |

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

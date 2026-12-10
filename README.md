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

For individual tasks, run a command directly:

```bash
npx firefox-css-theme install --github owner/repo
npx firefox-css-theme preview --github owner/repo
npx firefox-css-theme preview --profile 1
npx firefox-css-theme update
npx firefox-css-theme list
npx firefox-css-theme remove 1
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

| Option                   | Description                          | Default         |
| ------------------------ | ------------------------------------ | --------------- |
| `-h, --help`             | Show help                            |                 |
| `-v, --version`          | Show version number                  |                 |
| `-p, --profile <number>` | Profile number from `list --profile` | default profile |
| `-f, --force`            | Skip confirmation                    |                 |

### INSTALL

Install a theme into a Firefox profile.

```
install [--local [path] | --github <owner/repo> | --url <url> | --css <css>]
        [--target both|chrome|content]
        [--overwrite | --append]
        [--variant <name>]
        [--profile <number>]
        [--force]
```

| Option                   | Description                                                       | Default         |
| ------------------------ | ----------------------------------------------------------------- | --------------- |
| `--local [path]`         | CSS file or its parent folder                                     | `.`             |
| `--github <owner/repo>`  | GitHub repository                                                 |                 |
| `--url <url>`            | Theme URL                                                         |                 |
| `--css <css>`            | CSS snippet                                                       |                 |
| `-t, --target <target>`  | `both`, `chrome` (userChrome.css), or `content` (userContent.css) | `both`          |
| `--overwrite`            | Replace existing themes                                           | on              |
| `--append`               | Keep existing themes                                              |                 |
| `--variant <name>`       | `ffcss.yaml` variant                                              | prompt          |

```bash
npx firefox-css-theme install --github owner/repo
npx firefox-css-theme install --local ./my-theme --profile 1 --target content --append --force
```

### PREVIEW

Preview a theme, or one profile's setup, in a temporary Firefox window.

```
preview [--local [path] | --github <owner/repo> | --url <url> | --css <css>]
        [--target both|chrome|content]
        [--variant <name>]
        [--profile <number>]
        [--binary <path>]
```

| Option                   | Description                                                       | Default         |
| ------------------------ | ----------------------------------------------------------------- | --------------- |
| `--local [path]`         | CSS file or its parent folder                                     |                 |
| `--github <owner/repo>`  | GitHub repository                                                 |                 |
| `--url <url>`            | Theme URL                                                         |                 |
| `--css <css>`            | CSS snippet                                                       |                 |
| `-t, --target <target>`  | `both`, `chrome` (userChrome.css), or `content` (userContent.css) | `both`          |
| `--variant <name>`       | `ffcss.yaml` variant                                              | prompt          |
| `-p, --profile <number>` | Profile number from `list --profile`. This profile's setup        | default profile |
| `-b, --binary <path>`    | Firefox executable                                                |                 |

```bash
npx firefox-css-theme preview --github owner/repo
npx firefox-css-theme preview --profile 1
```

### MANAGE

Move, enable, or disable one theme binding.

```
manage [theme] (--up | --down | --enable | --disable) [--profile <number>] [--force]
```

| Option                   | Description                          | Default         |
| ------------------------ | ------------------------------------ | --------------- |
| `[theme]`                | Theme number from `list`             |                 |
| `--up`                   | Move the binding up                  |                 |
| `--down`                 | Move the binding down                |                 |
| `--enable`               | Enable the binding                   |                 |
| `--disable`              | Disable the binding                  |                 |

```bash
npx firefox-css-theme manage 2 --up
npx firefox-css-theme manage 1 --disable --profile 1
```

### REMOVE

Remove one theme binding. Aliases: `rm`, `uninstall`.

```
remove [theme] [--profile <number>] [--force]
```

| Option                   | Description                                                                                            | Default         |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | --------------- |
| `[theme]`                | Theme number from `list`. The last binding also moves the theme to `chrome/.firefox-css-theme/backup/` |                 |

```bash
npx firefox-css-theme remove 1 --force
npx firefox-css-theme remove 2 --profile 1 --force
```

### LIST

List numbered profiles, or themes numbered across userChrome and then userContent. Alias: `ls`.

```
list [--profile [number]] [--target chrome|content] [--force]
```

| Option                   | Description                                                     | Default         |
| ------------------------ | --------------------------------------------------------------- | --------------- |
| `-p, --profile [number]` | Numbered themes in this profile. No number: numbered profiles   | default profile |
| `-t, --target <target>`  | Show `chrome` or `content`. Numbers stay in the shared sequence |                 |

```bash
npx firefox-css-theme list --profile
npx firefox-css-theme list --profile 1
```

### INFO

Print details for one theme number.

```
info [theme] [--profile <number>] [--open] [--force]
```

| Option                   | Description                          | Default         |
| ------------------------ | ------------------------------------ | --------------- |
| `[theme]`                | Theme number from `list`             |                 |
| `--open`                 | Open the theme source                |                 |

```bash
npx firefox-css-theme info 1
npx firefox-css-theme info 1 --open
```

### UPDATE

Update one remote theme, or every remote theme when no number is given.

```
update [theme] [--profile <number>] [--force]
```

| Option                   | Description                          | Default            |
| ------------------------ | ------------------------------------ | ------------------ |
| `[theme]`                | Theme number from `list`             | every remote theme |

```bash
npx firefox-css-theme update
npx firefox-css-theme update 1 --force
```

### CREATE

Scaffold a Firefox CSS theme project.

```
create [--name <name>] [--target chrome|content|both] [--force]
```

| Option                  | Description                    | Default  |
| ----------------------- | ------------------------------ | -------- |
| `-n, --name <name>`     | Theme name                     |          |
| `-t, --target <target>` | `chrome`, `content`, or `both` | `chrome` |

```bash
npx firefox-css-theme create
npx firefox-css-theme create --name "Quiet" --target both
```

### START

Launch Firefox with live reload.

```
start [--profile <number|temporary>] [--binary <path>] [--headless] [--atbc] [--no-toolbox] [--no-watch]
```

| Option                   | Description                    | Default         |
| ------------------------ | ------------------------------ | --------------- |
| `-p, --profile <number>` | Profile number, or `temporary` | default profile |
| `-b, --binary <path>`    | Firefox executable             |                 |
| `--headless`             | Headless Firefox               |                 |
| `--atbc`                 | Adaptive Tab Bar Colour        |                 |
| `--no-toolbox`           | No Browser Toolbox             |                 |
| `--no-watch`             | No file watching               |                 |

```bash
npx firefox-css-theme start
npx firefox-css-theme start --profile temporary --headless
```

### MCP

Start the MCP server.

```
mcp [--profile <number>] [--binary <path>]
```

| Option                   | Description                          | Default         |
| ------------------------ | ------------------------------------ | --------------- |
| `-b, --binary <path>`    | Firefox executable                   |                 |

```bash
npx firefox-css-theme mcp
npx firefox-css-theme mcp --profile 1
```

# Contributing

Thanks for helping improve `firefox-css-theme`.

## Development Setup

Prerequisites:

- [Bun](https://bun.sh/) `>= 1.4`: package management, formatting, and tests
- [Node.js](https://nodejs.org/) `>= 22.12`: verify the local build
- Firefox: run browser integration tests

```bash
git clone https://github.com/easonwong-de/Firefox-CSS-Theme.git
cd Firefox-CSS-Theme
bun install
```

## Commands

```bash
bun run build                  # Build project
bun run format                 # Format files
bun test                       # Run tests
bun start                      # Run the local build
```

## Workflows

- [`Test`](workflows/test.yml): build and test the package.
- [`Publish Package`](workflows/publish.yml): bump version and publish the package.

## Project Layout

```text
.
├── src/
│   ├── cli.ts                 # CLI entry point
│   ├── lib/                   # Firefox utilities, theme sources, bundles and profile storage
│   ├── commands/              # One implementation file per CLI command
│   └── tui/                   # React TUI
├── templates/                 # Starter files for `create`
└── tests/specs/               # CLI and MCP tests
```

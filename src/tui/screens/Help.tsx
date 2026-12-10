import { Text, useInput } from "ink";
import { useState } from "react";

import { SelectionWindow } from "../components/Selection.js";
import { Workspace } from "../components/Workspace.js";
import { back } from "../lib/keys.js";
import type { ScreenFrame } from "../types.js";

const helpLines = [
	"Browsing",
	"[↑/↓] Move through themes and profile actions",
	"[Enter] Show details or run the selected action",
	"[←/→] Switch between userChrome and userContent",
	"[Home/End] First or last theme",
	"[PgUp/PgDn] Scroll themes or details",
	"[Esc/⌫] Go back, or quit at Firefox profiles",
	"[Any other key] Close details",
	"[?] Show keyboard help",
	"",
	"Theme shortcuts",
	"[D] Disable · [E] Enable · [R] Remove · [O] Open",
	"[K/J] Move up/down",
	"[U] Update remote theme · [N] Rename custom theme",
	"",
	"Install or preview a theme",
	"[↑/↓] Choose a source",
	"[Enter] Open its input",
	"[Ctrl+Enter/Ctrl+S] Continue from the CSS snippet",
	"[Esc] Go back",
	"Preview opens a temporary Firefox window",
];

export function HelpScreen({ frame }: { frame: ScreenFrame }) {
	const [cursor, setCursor] = useState(0);
	useInput(
		(_input, key) => {
			if (key.upArrow || key.downArrow) {
				setCursor((index) =>
					Math.min(
						helpLines.length - 1,
						Math.max(0, index + (key.downArrow ? 1 : -1)),
					),
				);
			}
		},
		{ isActive: frame.active },
	);

	return (
		<Workspace
			{...frame}
			location="Keyboard help"
			navigation={[back, { key: ["↑", "↓"], label: "Scroll" }]}
		>
			<SelectionWindow
				paddingX={1}
				cursor={cursor}
				total={helpLines.length}
			>
				{helpLines.map((line, index) => (
					<Text key={index} wrap="truncate-end">
						{line || " "}
					</Text>
				))}
			</SelectionWindow>
		</Workspace>
	);
}

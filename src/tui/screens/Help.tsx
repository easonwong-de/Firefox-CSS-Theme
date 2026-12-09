import { Text, useInput } from "ink";
import { useState } from "react";

import { SelectionWindow } from "../components/SelectionWindow.js";
import { Workspace } from "../components/Workspace.js";
import { back } from "../lib/keys.js";
import type { ScreenFrame } from "./types.js";

const helpLines = [
	"Browsing",
	"[↑/↓] Move through themes and profile actions",
	"[Enter] Show details or run the selected action",
	"[←/→] Switch stylesheet",
	"[Home/End] First or last theme",
	"[PgUp/PgDn] Scroll themes or details",
	"[Esc] Close details or go back",
	"[q] Quit at Profiles",
	"",
	"Theme shortcuts",
	"[K/J] Move theme up or down",
	"[D] Disable · [E] Enable · [U] Update",
	"[R] Remove · [O] Open source",
	"",
	"Editing CSS",
	"[O] Open the CSS editor from the install form",
	"[Ctrl+Enter/Ctrl+S] Continue",
	"[Esc] Keep the draft and go back",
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

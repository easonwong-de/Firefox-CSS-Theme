import type { KeyHintItem } from "../types.js";

export const back: KeyHintItem = { key: ["Esc", "Backspace"], label: "Back" };
export const choose: KeyHintItem = { key: "Enter", label: "Select" };
export const select: KeyHintItem = {
	key: ["↑", "↓"],
	label: "Move",
	shortLabel: "",
};
export const help: KeyHintItem = { key: "?", label: "Help", optional: true };

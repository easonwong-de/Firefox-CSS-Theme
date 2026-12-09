import { useApp, useInput } from "ink";

import type { BusyState } from "../lib/feedback.js";
import type { Navigate, ScreenState } from "../types.js";

export function useNavigationKeys({
	screen,
	setScreen,
	busy,
	tooSmall,
	expanded,
	closeDetails,
	goBack,
}: {
	screen: ScreenState;
	setScreen: Navigate;
	busy: BusyState | null;
	tooSmall: boolean;
	expanded: boolean;
	closeDetails: () => void;
	goBack: () => void;
}): void {
	const { exit } = useApp();
	const editing =
		screen.name === "wizard-input" || screen.name === "wizard-css";

	useInput((input, key) => {
		if (key.ctrl && input === "c") {
			if (busy) busy.cancel?.();
			else exit();
		} else if (busy) {
			if (key.escape || key.backspace || input === "q") busy.cancel?.();
		} else if (tooSmall) {
			if (input === "q") exit();
		} else if (screen.name === "list" && expanded) {
			if (!key.pageUp && !key.pageDown) closeDetails();
		} else if (key.escape || (key.backspace && !editing)) {
			goBack();
		} else if (!editing && input === "q") {
			if (screen.name === "profile-select") exit();
			else goBack();
		} else if (!editing && input === "?" && screen.name !== "help") {
			setScreen({ name: "help", from: screen });
		}
	});
}

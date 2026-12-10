import { useApp, useInput } from "ink";

import type { BusyState } from "../lib/feedback.js";
import type { Navigate, ScreenState } from "../types.js";

export function useNavigationKeys({
	screen,
	setScreen,
	busy,
	tooSmall,
	expanded,
	editing,
	closeDetails,
	goBack,
}: {
	screen: ScreenState;
	setScreen: Navigate;
	busy: BusyState | null;
	tooSmall: boolean;
	expanded: boolean;
	editing: boolean;
	closeDetails: () => void;
	goBack: () => void;
}): void {
	const { exit } = useApp();

	useInput((input, key) => {
		const leaving = key.escape || (key.backspace && !editing);
		if (key.ctrl && input === "c") {
			if (busy) busy.cancel?.();
			else exit();
		} else if (busy) {
			if (key.escape || key.backspace) busy.cancel?.();
		} else if (tooSmall) {
			if (leaving) exit();
		} else if (screen.name === "list" && expanded) {
			if (!key.pageUp && !key.pageDown) closeDetails();
		} else if (leaving && screen.name === "profile-select") {
			exit();
		} else if (leaving) {
			goBack();
		} else if (!editing && input === "?" && screen.name !== "help") {
			setScreen({ name: "help", from: screen });
		}
	});
}

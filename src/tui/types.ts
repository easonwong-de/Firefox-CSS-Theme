import type { StyleTarget } from "../types.js";

export type ScreenState =
	| { name: "profile-select" }
	| { name: "unmanaged-prompt" }
	| { name: "list" }
	| { name: "detail"; themeId: string }
	| { name: "confirm-remove"; themeId: string }
	| { name: "wizard"; mode: "install" | "add" }
	| { name: "wizard-textarea"; mode: "install" | "add" }
	| { name: "wizard-target"; mode: "install" | "add"; css: string }
	| {
			name: "wizard-confirm-replace";
			source?: string;
			css?: string;
			target?: StyleTarget;
	  };

export interface KeyHintItem {
	key: string;
	label: string;
}

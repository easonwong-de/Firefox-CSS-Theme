import type { ComponentProps } from "react";

import type { Workspace } from "./components/Workspace.js";

type Screen =
	| { name: "profile-select" }
	| { name: "unmanaged-prompt" }
	| { name: "list" }
	| { name: "confirm-remove"; themeId: string }
	| { name: "rename"; themeId: string }
	| { name: "preview-setup" }
	| { name: "wizard-input" }
	| { name: "wizard-target" }
	| { name: "wizard-variant" }
	| { name: "wizard-css" }
	| { name: "wizard-install-options" }
	| { name: "wizard-preview-options" }
	| { name: "wizard-preview-atbc" }
	| { name: "wizard-confirm-replace" };

export type ScreenState = Screen | { name: "help"; from: Screen };

export type OverviewFocus =
	"themes" | "install" | "update" | "preview" | "preview-theme";

export interface KeyHintItem {
	key: string | string[];
	label: string;
	optional?: boolean;
}

export type InstallScreenName = Extract<Screen["name"], `wizard-${string}`>;
export type Navigate = (screen: ScreenState) => void;

export function isInstallScreen(
	name: ScreenState["name"],
): name is InstallScreenName {
	return name.startsWith("wizard-");
}

export type ScreenFrame = Omit<
	ComponentProps<typeof Workspace>,
	"children" | "location" | "navigation" | "actions"
> & { active: boolean };

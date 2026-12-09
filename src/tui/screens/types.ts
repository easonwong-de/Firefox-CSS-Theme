import type { ComponentProps } from "react";

import type { Workspace } from "../components/Workspace.js";

export type ScreenFrame = Omit<
	ComponentProps<typeof Workspace>,
	"children" | "location" | "navigation" | "actions"
> & { active: boolean };

import { Box, Text } from "ink";

import { palette } from "../lib/layout.js";
import type { OverviewFocus } from "../types.js";

export interface ProfileAction {
	id: Exclude<OverviewFocus, "themes">;
	shortLabel: string;
	label: string;
	run: () => void;
}

export function ProfileActions({
	profileActions,
	focus,
	compactActions,
	profileSpacing,
}: {
	profileActions: ProfileAction[];
	focus: OverviewFocus;
	compactActions: boolean;
	profileSpacing: number;
}) {
	return (
		<Box
			aria-role="menu"
			aria-label="Profile actions"
			flexDirection={compactActions ? "row" : "column"}
			paddingX={1}
			marginTop={profileSpacing}
			gap={compactActions ? 2 : 0}
		>
			{profileActions.map((action) => {
				const highlighted = action.id === focus;
				return (
					<Box
						key={action.id}
						aria-role="menuitem"
						aria-state={{ selected: highlighted }}
					>
						<Text
							bold={highlighted}
							color={highlighted ? palette.accent : undefined}
						>
							{highlighted ? "> " : "  "}
							{compactActions ? action.shortLabel : action.label}
						</Text>
					</Box>
				);
			})}
		</Box>
	);
}

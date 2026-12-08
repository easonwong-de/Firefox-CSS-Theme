import path from "node:path";

import { Box, Text, useInput } from "ink";
import type React from "react";

import type { ProfileInfo } from "../../types.js";
import { KeyHints } from "../components/KeyHints.js";

/** Renders the Firefox profile selector view. */
export function ProfileSelectView({
	profiles,
	cursor,
	activeCounts,
	onCursorChange,
	onSelect,
	onQuit,
}: {
	profiles: ProfileInfo[];
	cursor: number;
	activeCounts: Record<string, number>;
	onCursorChange: (next: number) => void;
	onSelect: (profile: ProfileInfo) => void;
	onQuit: () => void;
}): React.JSX.Element {
	useInput((input, key) => {
		if (input === "q" || key.escape) {
			onQuit();
		} else if (profiles.length === 0) {
			return;
		} else if (key.upArrow || input === "k") {
			onCursorChange(cursor > 0 ? cursor - 1 : profiles.length - 1);
		} else if (key.downArrow || input === "j") {
			onCursorChange(cursor < profiles.length - 1 ? cursor + 1 : 0);
		} else if (key.return) {
			const selectedProfile = profiles[cursor];
			if (selectedProfile) onSelect(selectedProfile);
		}
	});

	return (
		<Box flexDirection="column">
			{profiles.length === 0 ? (
				<Text color="red">No Firefox profiles found.</Text>
			) : (
				<Box flexDirection="column">
					{profiles.map((profile, idx) => {
						const selected = idx === cursor;
						const activeCount = activeCounts[profile.name] ?? 0;
						return (
							<Text
								key={profile.name}
								color={selected ? "cyan" : undefined}
							>
								{selected ? "> " : "  "}
								{profile.name}
								{profile.isDefault ? (
									<Text dimColor> (default)</Text>
								) : null}
								{selected && (
									<>
										<Text dimColor>
											{" "}
											- {path.basename(profile.path)}
										</Text>{" "}
										<Text
											color={
												activeCount > 0
													? "green"
													: "gray"
											}
										>
											[{activeCount}{" "}
											{activeCount === 1
												? "theme"
												: "themes"}{" "}
											active]
										</Text>
									</>
								)}
							</Text>
						);
					})}
				</Box>
			)}
			<KeyHints
				rows={[
					[
						{ key: "↑/↓", label: "Move" },
						{ key: "Enter", label: "Select" },
						{ key: "Esc/q", label: "Quit" },
					],
				]}
			/>
		</Box>
	);
}

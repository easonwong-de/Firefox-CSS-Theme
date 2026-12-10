import { basename } from "node:path";

import { Text } from "ink";

import type { ProfileInfo } from "../../types.js";
import { Menu } from "../components/Menu.js";
import { Workspace } from "../components/Workspace.js";
import type { ProfilesWorkflow } from "../hooks/profiles.js";
import { choose, help, select } from "../lib/keys.js";
import type { ScreenFrame } from "../types.js";

export function ProfilesScreen({
	frame,
	picker,
	openProfile,
}: {
	frame: ScreenFrame;
	picker: ProfilesWorkflow;
	openProfile: (profile: ProfileInfo) => void;
}) {
	const { profiles, activeCounts, profileCursor, setProfileCursor } = picker;
	const navigation = [
		{ key: ["Esc", "Backspace"], label: "Quit" },
		...(profiles.length ? [choose, select] : []),
	];
	return (
		<Workspace
			{...frame}
			location="Firefox profiles"
			navigation={navigation}
			actions={[help]}
		>
			{profiles.length ? (
				<Menu
					items={profiles.map((profile) => ({
						id: profile.path,
						label: profile.name,
						description: [
							profile.isDefault ? "Default" : "",
							activeCounts[profile.path] === undefined
								? "Active count unavailable"
								: `${activeCounts[profile.path]} active`,
							basename(profile.path),
						]
							.filter(Boolean)
							.join(" · "),
					}))}
					cursor={profileCursor}
					onCursor={setProfileCursor}
					onChoose={(index) => openProfile(profiles[index])}
					active={frame.active}
				/>
			) : (
				<Text>
					Open Firefox to create a profile, then restart this tool.
				</Text>
			)}
		</Workspace>
	);
}

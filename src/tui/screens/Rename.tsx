import { Box } from "ink";
import { useState } from "react";

import type { InstalledThemeEntry } from "../../types.js";
import { TextEntry } from "../components/Input.js";
import { Workspace } from "../components/Workspace.js";
import type { ScreenFrame } from "../types.js";

export function RenameThemeScreen({
	frame,
	entry,
	onRename,
}: {
	frame: ScreenFrame;
	entry: InstalledThemeEntry;
	onRename: (name: string) => void;
}) {
	const [name, setName] = useState(entry.name);
	const [error, setError] = useState<string>();
	return (
		<Workspace
			{...frame}
			notice={error ? { type: "error", text: error } : frame.notice}
			location={`Rename ${entry.name}`}
			locationGap={0}
			navigation={[
				{ key: "Esc", label: "Back" },
				{ key: "Enter", label: "Save" },
			]}
		>
			<Box flexDirection="column" flexShrink={0}>
				<TextEntry
					value={name}
					multiline={false}
					active={frame.active}
					onChange={(value) => {
						setError(undefined);
						setName(value);
					}}
					onSubmit={() => {
						if (name.trim()) onRename(name);
						else setError("Enter a theme name.");
					}}
					maxLines={1}
					last
				/>
			</Box>
		</Workspace>
	);
}

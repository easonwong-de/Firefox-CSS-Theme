import { useState } from "react";

import { handleUnmanagedChrome } from "../../lib/store.js";
import type { UnmanagedChromeAction } from "../../types.js";
import { Choice } from "../components/Choice.js";
import { Workspace } from "../components/Workspace.js";
import type { ThemesWorkflow } from "../hooks/themes.js";
import { back, choose, help, select } from "../lib/keys.js";
import type { ScreenFrame } from "../types.js";

const options = [
	{ label: "Move to backup folder", action: "backup" },
	{ label: "Store as custom theme", action: "store" },
	{ label: "Permanently delete files…", action: "purge" },
] as const;
const confirmationOptions = ["Cancel", "Permanently delete files"];

export function ManageFilesScreen({
	frame,
	themes,
	cursor,
	onCursor,
	report,
}: {
	frame: ScreenFrame;
	themes: ThemesWorkflow;
	cursor: number;
	onCursor: (cursor: number) => void;
	report: (text: string) => void;
}) {
	const [purgeCursor, setPurgeCursor] = useState<number>();
	const confirmingPurge = purgeCursor !== undefined;

	function apply(action: UnmanagedChromeAction): void {
		themes.mutateProfile("manage unmanaged files", (profile) => {
			const { manifest, message } = handleUnmanagedChrome(
				profile.path,
				action,
			);
			themes.showThemes(manifest);
			report(message);
		});
	}

	function onChoose(index: number): void {
		if (confirmingPurge) {
			setPurgeCursor(undefined);
			onCursor(0);
			if (index === 1) apply("purge");
		} else {
			const { action } = options[index];
			if (action === "purge") setPurgeCursor(0);
			else apply(action);
		}
	}

	return (
		<Workspace
			{...frame}
			location={
				confirmingPurge
					? "Permanently delete unmanaged chrome files?"
					: 'This profile has files in "chrome" folder.'
			}
			locationGap={0}
			navigation={[back, choose, select]}
			actions={[help]}
		>
			<Choice
				rounds={[
					{
						title: "",
						items: confirmingPurge
							? confirmationOptions
							: options.map(({ label }) => label),
						cursor: purgeCursor ?? cursor,
					},
				]}
				onCursor={confirmingPurge ? setPurgeCursor : onCursor}
				onChoose={onChoose}
				active={frame.active}
			/>
		</Workspace>
	);
}

import {
	adoptUnmanagedChrome,
	backupUnmanagedChrome,
} from "../../theme-store.js";
import { Choice } from "../components/Choice.js";
import { Workspace } from "../components/Workspace.js";
import type { ThemesWorkflow } from "../hooks/useThemes.js";
import { back, choose, help, select } from "../lib/keys.js";
import type { ScreenFrame } from "../types.js";

const options = ["Store as local theme", "Move to backup folder"];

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
	function onChoose(index: number): void {
		if (index === 0) {
			themes.mutateProfile("store existing files", (profile) => {
				themes.showThemes(adoptUnmanagedChrome(profile.path));
				report('Stored existing files as "custom theme 0".');
			});
		} else {
			themes.mutateProfile("move existing files to backup", (profile) => {
				const { manifest, backupPath } = backupUnmanagedChrome(
					profile.path,
				);
				themes.showThemes(manifest);
				report(`Moved existing files to ${backupPath}.`);
			});
		}
	}

	return (
		<Workspace
			{...frame}
			location='This profile has files in "chrome" folder.'
			locationGap={0}
			navigation={[back, choose, select]}
			actions={[help]}
		>
			<Choice
				rounds={[{ title: "", items: options, cursor }]}
				onCursor={onCursor}
				onChoose={onChoose}
				active={frame.active}
			/>
		</Workspace>
	);
}

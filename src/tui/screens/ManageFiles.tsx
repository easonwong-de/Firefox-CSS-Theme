import { adoptUnmanagedChrome, eraseChromeDir } from "../../theme-store.js";
import { Choice } from "../components/Choice.js";
import { Workspace } from "../components/Workspace.js";
import type { ThemesWorkflow } from "../hooks/useThemes.js";
import { back, choose, help, select } from "../lib/keys.js";
import type { ScreenFrame } from "./types.js";

export function ManageFilesScreen({
	frame,
	themes,
	confirming,
	cursor,
	onCursor,
	onReview,
	onCancel,
	report,
}: {
	frame: ScreenFrame;
	themes: ThemesWorkflow;
	confirming: boolean;
	cursor: number;
	onCursor: (cursor: number) => void;
	onReview: () => void;
	onCancel: () => void;
	report: (text: string) => void;
}) {
	function onChoose(index: number): void {
		if (index !== 0) {
			if (confirming) onCancel();
			else onReview();
		} else if (confirming) {
			themes.mutateProfile("delete existing files", (profile) => {
				themes.showThemes(eraseChromeDir(profile.path));
				report("Deleted existing files from chrome/.");
			});
		} else {
			themes.mutateProfile("manage existing files", (profile) => {
				themes.showThemes(adoptUnmanagedChrome(profile.path));
				report('Saved existing files as "custom theme 0".');
			});
		}
	}

	return (
		<Workspace
			{...frame}
			location={
				confirming ? "Confirm file deletion" : "Manage existing CSS"
			}
			navigation={[back, choose, select]}
			actions={[help]}
		>
			<Choice
				options={
					confirming
						? ["Delete all files", "Keep files"]
						: ["Keep and manage files", "Review file deletion"]
				}
				description={
					confirming
						? "Permanently delete all files in chrome/?"
						: "This profile has files in chrome/."
				}
				cursor={cursor}
				onCursor={onCursor}
				onChoose={onChoose}
				active={frame.active}
			/>
		</Workspace>
	);
}

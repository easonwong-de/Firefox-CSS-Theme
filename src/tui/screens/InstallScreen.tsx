import { Workspace } from "../components/Workspace.js";
import type { InstallWorkflow } from "../hooks/useInstall.js";
import { back, choose, select } from "../lib/keys.js";
import type { InstallScreenName } from "../types.js";
import { InstallForm, type InstallStep } from "./InstallForm.js";
import type { ScreenFrame } from "./types.js";

const steps: Record<InstallScreenName, InstallStep> = {
	"wizard-input": "source",
	"wizard-css": "css",
	"wizard-target": "target",
	"wizard-install-options": "mode",
	"wizard-confirm-replace": "replace",
};

export function InstallScreen({
	frame,
	name,
	workflow,
}: {
	frame: ScreenFrame;
	name: InstallScreenName;
	workflow: InstallWorkflow;
}) {
	const step = steps[name];
	const { drafts, sourceCursor, targetCursor, modeCursor } = workflow;
	const editing = step === "source" || step === "css";
	const cursor = editing
		? sourceCursor
		: step === "target"
			? targetCursor
			: modeCursor;

	const navigation = [
		editing ? { key: "Esc", label: "Back" } : back,
		step === "css"
			? { key: ["Ctrl+Enter", "Ctrl+S"], label: "Continue" }
			: step === "source"
				? { key: "Enter", label: "Continue", shortLabel: "Next" }
				: choose,
	];
	const actions =
		step === "css"
			? []
			: step === "source" && sourceCursor === 3
				? [{ key: "O", label: "Open" }, select]
				: [select];

	function onSubmit(): void {
		if (editing) void workflow.submitSource();
		else if (step === "target") workflow.showInstallOptions();
		else if (step === "mode" && modeCursor !== 0)
			workflow.reviewReplacement();
		else if (modeCursor === 0) workflow.applyTheme(step === "mode");
		else workflow.goBack(name);
	}

	return (
		<Workspace
			{...frame}
			location="Install a theme from:"
			navigation={navigation}
			actions={actions}
		>
			<InstallForm
				drafts={drafts}
				sourceCursor={sourceCursor}
				step={step}
				cursor={cursor}
				target={
					step === "mode" || step === "replace"
						? workflow.target
						: undefined
				}
				rows={frame.rows}
				hasNotice={Boolean(frame.notice)}
				active={frame.active}
				onMove={(index) => {
					workflow.clearError();
					if (step === "target") workflow.setTargetCursor(index);
					else if (step === "source") workflow.setSourceCursor(index);
					else workflow.setModeCursor(index);
				}}
				onChange={(value) => {
					workflow.clearError();
					workflow.setDraft(value);
				}}
				onSubmit={onSubmit}
				onOpenCss={workflow.openCss}
			/>
		</Workspace>
	);
}

import { themeSources } from "../../lib/theme-sources.js";
import { Workspace } from "../components/Workspace.js";
import type { InstallWorkflow } from "../hooks/useInstall.js";
import { back, choose, select } from "../lib/keys.js";
import type { InstallScreenName, ScreenFrame } from "../types.js";
import { InstallForm, type InstallStep } from "./InstallForm.js";

const steps: Record<InstallScreenName, InstallStep> = {
	"wizard-input": "source",
	"wizard-css": "css",
	"wizard-variant": "variant",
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
	const { drafts, sourceCursor, sourceFieldOpen, targetCursor, modeCursor } =
		workflow;
	const editing = step === "source" || step === "css";
	const cssField =
		step === "css" ||
		(step === "source" &&
			sourceFieldOpen &&
			themeSources[sourceCursor].id === "css");
	const textField = cssField || (step === "source" && sourceFieldOpen);
	const cursor = editing
		? sourceCursor
		: step === "target"
			? targetCursor
			: step === "variant"
				? workflow.variantCursor
				: modeCursor;

	const navigation = [
		textField ? { key: "Esc", label: "Back" } : back,
		cssField
			? { key: ["Ctrl+Enter", "Ctrl+S"], label: "Continue" }
			: step === "source"
				? { key: "Enter", label: "Continue", shortLabel: "Next" }
				: choose,
	];
	const actions = textField ? [] : [select];

	function onSubmit(): void {
		if (step === "source" && !sourceFieldOpen) workflow.openSourceField();
		else if (editing) void workflow.submitSource();
		else if (step === "variant")
			workflow.chooseVariant(workflow.variantCursor);
		else if (step === "target") workflow.showInstallOptions();
		else if (step === "mode" && modeCursor === 0)
			workflow.reviewReplacement();
		else if (step === "mode") workflow.applyTheme(true);
		else if (modeCursor === 0) workflow.applyTheme(false);
		else workflow.goBack(name);
	}

	return (
		<Workspace
			{...frame}
			location={
				workflow.intent === "preview"
					? "Preview a theme"
					: "Install a theme"
			}
			locationGap={0}
			navigation={navigation}
			actions={actions}
		>
			<InstallForm
				drafts={drafts}
				sourceCursor={sourceCursor}
				sourceOpen={sourceFieldOpen || step !== "source"}
				step={step}
				targetOptions={workflow.targetOptions}
				variants={workflow.variants}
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
					else if (step === "variant")
						workflow.setVariantCursor(index);
					else if (step === "source") workflow.setSourceCursor(index);
					else workflow.setModeCursor(index);
				}}
				onChange={(value) => {
					workflow.clearError();
					workflow.setDraft(value);
				}}
				onSubmit={onSubmit}
			/>
		</Workspace>
	);
}

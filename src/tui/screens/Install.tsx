import { Box, Text, useInput } from "ink";

import { themeSources } from "../../lib/prompts.js";
import { targetLabels } from "../../lib/stylesheets.js";
import type { ThemeTarget } from "../../types.js";
import { TextEntry } from "../components/Input.js";
import { QuestionSection } from "../components/Tree.js";
import { Workspace } from "../components/Workspace.js";
import type { InstallWorkflow } from "../hooks/install.js";
import { back, choose, select } from "../lib/keys.js";
import { framePadding } from "../lib/layout.js";
import type { InstallScreenName, ScreenFrame } from "../types.js";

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
		else if (step === "mode" && modeCursor === 0) workflow.applyTheme();
		else if (step === "mode") workflow.reviewReplacement();
		else if (modeCursor === 0) workflow.applyTheme("backup");
		else if (modeCursor === 1) workflow.applyTheme("delete");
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

type InstallStep = "source" | "css" | "variant" | "target" | "mode" | "replace";

const targetLabel = (target: ThemeTarget) =>
	target === "both" ? "both" : targetLabels[target];

const choices = {
	mode: {
		title: "Choose an installation mode",
		items: ["Append to existing setup", "Overwrite all existing themes"],
		shortItems: ["Append", "Overwrite"],
	},
	replace: {
		title: "Overwrite all existing themes?",
		items: [
			"Back up and replace",
			"Permanently delete and replace",
			"Cancel",
		],
		shortItems: ["Back up", "Delete and replace", "Cancel"],
	},
};

function InstallForm({
	drafts,
	sourceCursor,
	sourceOpen,
	step,
	cursor,
	target,
	targetOptions,
	variants = [],
	rows,
	hasNotice,
	active,
	onMove,
	onChange,
	onSubmit,
}: {
	drafts: string[];
	sourceCursor: number;
	sourceOpen: boolean;
	step: InstallStep;
	cursor: number;
	target?: ThemeTarget;
	targetOptions: readonly ThemeTarget[];
	variants?: readonly string[];
	rows: number;
	hasNotice: boolean;
	active: boolean;
	onMove: (index: number) => void;
	onChange: (value: string) => void;
	onSubmit: () => void;
}) {
	const editingCss = step === "css";
	const choosing = step !== "source" && !editingCss;
	const pickingSource = step === "source" && !sourceOpen;
	const padding = framePadding(rows);
	const source = themeSources[sourceCursor];
	const css = source.id === "css";
	const targetItems = targetOptions.map(targetLabel);
	const showSettledTarget =
		Boolean(target) && step !== "target" && targetOptions.length > 0;
	const option =
		step === "target"
			? {
					title: "Choose userChrome, userContent, or both",
					items: targetItems,
					shortItems: targetItems,
				}
			: step === "variant"
				? {
						title: "Choose a theme variant",
						items: [...variants],
						shortItems: [...variants],
					}
				: choosing
					? choices[step]
					: undefined;
	useInput(
		(_input, key) => {
			if (key.upArrow || (choosing && key.leftArrow))
				onMove(Math.max(0, cursor - 1));
			else if (key.downArrow || (choosing && key.rightArrow))
				onMove(
					Math.min(
						(option?.items.length ?? themeSources.length) - 1,
						cursor + 1,
					),
				);
			else if ((choosing || pickingSource) && key.return) onSubmit();
		},
		{ isActive: active && (pickingSource || choosing) },
	);

	const sourceStep = step === "source";
	const wantsField = editingCss || (sourceStep && sourceOpen);
	const editorActive = active && wantsField;
	const bodyRows = rows - 6 - padding * 3 - Number(hasNotice);
	const compact = sourceStep ? bodyRows < 6 : bodyRows < 12;
	const later = showSettledTarget || Boolean(option);
	const root = compact ? 0 : 1;
	const sourceItems = compact ? 1 : themeSources.length;
	const sourceHeading = compact ? 0 : 1;
	let connector = !compact && (wantsField || later) ? 1 : 0;
	const settledRows =
		showSettledTarget && !compact
			? 1 + targetItems.length + (option ? 1 : 0)
			: showSettledTarget
				? 1
				: 0;
	const optionRows = option ? (compact ? 1 : 1 + option.items.length) : 0;
	let editorRows = Math.max(
		0,
		bodyRows -
			root -
			sourceHeading -
			sourceItems -
			connector -
			settledRows -
			optionRows,
	);
	const showEditor = wantsField && editorRows > 0;
	if (wantsField && !showEditor && !later) connector = 0;
	if (!showEditor) editorRows = 0;
	const sourceContinues = connector > 0;
	const editorLast = showEditor && !later;
	const treeOffset =
		root + sourceHeading + sourceItems + (showEditor ? connector : 0);

	return (
		<Box flexDirection="column" flexShrink={0}>
			{!compact && <Text dimColor>│</Text>}
			<QuestionSection
				title="Choose a source"
				items={themeSources.map(({ label }) => label)}
				cursor={sourceCursor}
				settled={sourceOpen || !sourceStep}
				continued={sourceContinues}
				compact={compact}
			/>
			{showEditor && (
				<TextEntry
					key={source.label}
					value={drafts[sourceCursor]}
					example={sourceStep ? source.example : undefined}
					multiline={css}
					active={editorActive}
					onChange={onChange}
					onSubmit={onSubmit}
					treeOffset={compact ? undefined : treeOffset}
					maxLines={css ? editorRows : 1}
					last={editorLast}
				/>
			)}
			{showEditor && later && !compact && <Text dimColor>│</Text>}
			{showSettledTarget && target && (
				<QuestionSection
					title="Choose userChrome, userContent, or both"
					items={targetItems}
					cursor={targetOptions.indexOf(target)}
					settled
					continued={Boolean(option) && !compact}
					compact={compact}
				/>
			)}
			{option && (
				<QuestionSection
					title={option.title}
					items={compact ? option.shortItems : option.items}
					cursor={cursor}
					settled={false}
					continued={false}
					compact={compact}
				/>
			)}
		</Box>
	);
}

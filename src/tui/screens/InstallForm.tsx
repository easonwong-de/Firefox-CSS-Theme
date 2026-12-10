import { Box, Text, useInput } from "ink";

import { targetLabels } from "../../lib/stylesheets.js";
import { themeSources } from "../../lib/theme-sources.js";
import type { ThemeTarget } from "../../types.js";
import { QuestionSection } from "../components/QuestionTree.js";
import { TextEntry } from "../components/TextEntry.js";
import { framePadding } from "../lib/layout.js";

export type InstallStep =
	"source" | "css" | "variant" | "target" | "mode" | "replace";

const targetLabel = (target: ThemeTarget) =>
	target === "both" ? "both" : targetLabels[target];

const choices = {
	mode: {
		title: "Choose an installation mode",
		items: ["Overwrite all existing themes", "Append to existing setup"],
		shortItems: ["Overwrite", "Append"],
	},
	replace: {
		title: "Overwrite all existing themes?",
		items: ["Replace and install", "Cancel"],
		shortItems: ["Replace", "Cancel"],
	},
};

export function InstallForm({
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
	const targetShortItems = targetOptions.map((item) =>
		item === "both" ? "both" : item === "chrome" ? "Chrome" : "Content",
	);
	const showSettledTarget =
		Boolean(target) && step !== "target" && targetOptions.length > 0;
	const option =
		step === "target"
			? {
					title: "Choose installation target",
					items: targetItems,
					shortItems: targetShortItems,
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
					title="Choose installation target"
					items={compact ? targetShortItems : targetItems}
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

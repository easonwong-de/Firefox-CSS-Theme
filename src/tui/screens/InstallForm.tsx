import { Box, Text, useInput } from "ink";

import type { StyleTarget } from "../../types.js";
import { TextEntry } from "../components/TextEntry.js";
import { framePadding, palette, terminalText } from "../lib/layout.js";
import { targetLabels } from "../lib/utils.js";

const installSources = [
	{ label: "GitHub repo", example: "owner/repo" },
	{ label: "URL", example: "https://gist.github.com/owner/id" },
	{ label: "Local folder/file", example: process.cwd() },
	{ label: "CSS (write-in)", example: "" },
];

export type InstallStep = "source" | "css" | "target" | "mode" | "replace";

const choices = {
	target: {
		title: "Choose target:",
		items: [targetLabels.chrome, targetLabels.content],
		shortItems: [targetLabels.chrome, targetLabels.content],
	},
	mode: {
		title: "Append or replace:",
		items: ["Append to existing setup", "Replace all installed themes"],
		shortItems: ["Append", "Replace all themes"],
	},
	replace: {
		title: "Replace all installed themes?",
		items: ["Replace and install", "Cancel"],
		shortItems: ["Replace", "Cancel"],
	},
};

export function InstallForm({
	drafts,
	sourceCursor,
	step,
	cursor,
	target,
	rows,
	hasNotice,
	active,
	onMove,
	onChange,
	onSubmit,
	onOpenCss,
}: {
	drafts: string[];
	sourceCursor: number;
	step: InstallStep;
	cursor: number;
	target?: StyleTarget;
	rows: number;
	hasNotice: boolean;
	active: boolean;
	onMove: (index: number) => void;
	onChange: (value: string) => void;
	onSubmit: () => void;
	onOpenCss: () => void;
}) {
	const editingCss = step === "css";
	const choosing = step !== "source" && !editingCss;
	const padding = framePadding(rows);
	useInput(
		(input, key) => {
			if (key.upArrow || (choosing && key.leftArrow))
				onMove(Math.max(0, cursor - 1));
			else if (key.downArrow || (choosing && key.rightArrow))
				onMove(Math.min(choosing ? 1 : 3, cursor + 1));
			else if (choosing && key.return) onSubmit();
			else if (
				!choosing &&
				sourceCursor === 3 &&
				(key.return || input.toLowerCase() === "o")
			)
				onOpenCss();
		},
		{ isActive: active && !editingCss },
	);

	const sourceStep = step === "source";
	const css = sourceCursor === 3 && !sourceStep;
	const option = choosing ? choices[step] : undefined;
	const bodyRows = rows - 6 - padding * 3 - Number(hasNotice);
	const compact = !sourceStep && bodyRows < 12;
	const sourceRows = compact ? 2 : 4;
	const treeGap = compact ? 0 : padding;
	const inlineTarget = compact && bodyRows < 7;
	const targetRows = target && !inlineTarget ? 2 : 0;
	const optionRows = option ? (compact ? 2 : 3 + treeGap * 2) : 0;
	const editorRows = Math.max(
		1,
		bodyRows - sourceRows - targetRows - optionRows - treeGap,
	);

	return (
		<Box flexDirection="column" flexShrink={0}>
			<Box
				paddingX={1}
				flexDirection={compact ? "row" : "column"}
				flexWrap={compact ? "wrap" : "nowrap"}
			>
				{installSources.map(({ label, example }, index) => {
					const selected = index === sourceCursor;
					const draft = drafts[index];
					if (sourceStep && selected && index !== 3) {
						return (
							<TextEntry
								key={label}
								label={label}
								example={example}
								value={draft}
								multiline={false}
								inline
								active={active}
								onChange={onChange}
								onSubmit={onSubmit}
							/>
						);
					}
					return (
						<Box key={label} width={compact ? "50%" : undefined}>
							<Text
								bold={sourceStep && selected}
								color={
									sourceStep && selected
										? palette.accent
										: undefined
								}
								wrap="truncate-end"
							>
								{sourceStep ? (
									selected ? (
										"> "
									) : (
										"  "
									)
								) : selected ? (
									<Text color={palette.ok}>✓ </Text>
								) : (
									"  "
								)}
								{label}
								{index !== 3 && draft && !compact && (
									<Text dimColor> {terminalText(draft)}</Text>
								)}
							</Text>
						</Box>
					);
				})}
			</Box>
			{css && (
				<>
					{treeGap > 0 && <Text dimColor>│</Text>}
					<TextEntry
						value={drafts[3]}
						multiline
						active={editingCss && active}
						onChange={onChange}
						onSubmit={onSubmit}
						treeOffset={sourceRows + treeGap}
						maxLines={editorRows}
					/>
				</>
			)}
			{target && !inlineTarget && (
				<Box marginBottom={1}>
					<Text>
						<Text dimColor>├─ </Text>
						<Text color={palette.ok}>✓ </Text>
						{targetLabels[target]}
					</Text>
				</Box>
			)}
			{option && (
				<>
					{treeGap > 0 && <Text dimColor>│</Text>}
					<Text bold wrap="truncate-end">
						<Text dimColor>└─ </Text>
						{option.title}
						{target && inlineTarget && (
							<Text dimColor> · {targetLabels[target]}</Text>
						)}
					</Text>
					<Box
						flexDirection={compact ? "row" : "column"}
						paddingX={3}
						marginTop={treeGap}
						gap={compact ? 2 : 0}
					>
						{(compact ? option.shortItems : option.items).map(
							(label, index) => (
								<Box
									key={label}
									aria-role="button"
									aria-state={{ selected: cursor === index }}
								>
									<Text
										bold={cursor === index}
										color={
											cursor === index
												? palette.accent
												: undefined
										}
									>
										{cursor === index ? "> " : "  "}
										{label}
									</Text>
								</Box>
							),
						)}
					</Box>
				</>
			)}
		</Box>
	);
}

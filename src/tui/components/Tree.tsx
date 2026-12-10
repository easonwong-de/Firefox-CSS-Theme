import { Box, Text } from "ink";

import { palette, visibleRange } from "../lib/layout.js";

export interface QuestionRound {
	title: string;
	items: string[];
	cursor: number;
	settled?: boolean;
}

const windowSize = 8;

export function ChoiceMark({
	selected,
	settled = false,
	label,
}: {
	selected: boolean;
	settled?: boolean;
	label: string;
}) {
	const tone = selected ? palette.accent : undefined;
	const glyph = selected ? (settled ? "✓" : ">") : " ";
	return (
		<>
			<Text bold={selected} color={tone}>
				{glyph}{" "}
			</Text>
			<Text bold={selected} color={tone} wrap="truncate-end">
				{label}
			</Text>
		</>
	);
}

export function ChoiceList({
	items,
	cursor,
	settled = false,
}: {
	items: string[];
	cursor: number;
	settled?: boolean;
}) {
	const [start, end] = visibleRange(
		items.length,
		Math.max(0, Math.min(cursor, items.length - 1)),
		windowSize,
	);
	return (
		<Box
			flexDirection="column"
			flexShrink={0}
			marginTop={1}
			marginBottom={1}
			paddingX={2}
		>
			{items.slice(start, end).map((label, offset) => {
				const index = start + offset;
				const selected = cursor === index;
				return (
					<Box
						key={`${index}:${label}`}
						aria-role="button"
						aria-state={{ selected }}
					>
						<ChoiceMark
							selected={selected}
							settled={settled}
							label={label}
						/>
					</Box>
				);
			})}
		</Box>
	);
}

export function QuestionSection({
	title,
	items,
	cursor,
	settled = false,
	continued,
	compact = false,
}: QuestionRound & { continued: boolean; compact?: boolean }) {
	const [start, end] = visibleRange(
		items.length,
		Math.max(0, Math.min(cursor, items.length - 1)),
		windowSize,
	);
	return (
		<>
			{!compact && (
				<Text bold wrap="truncate-end">
					<Text dimColor>{continued ? "├─ " : "└─ "}</Text>
					{title}
				</Text>
			)}
			<Box
				flexDirection={compact ? "row" : "column"}
				flexWrap={compact ? "wrap" : "nowrap"}
				paddingX={continued || compact ? 0 : 2}
				gap={compact ? 2 : 0}
			>
				{items.slice(start, end).map((label, offset) => {
					const index = start + offset;
					const selected = cursor === index;
					return (
						<Box
							key={`${index}:${label}`}
							aria-role="button"
							aria-state={{ selected }}
						>
							{continued && !compact && <Text dimColor>│ </Text>}
							<ChoiceMark
								selected={selected}
								settled={settled}
								label={label}
							/>
						</Box>
					);
				})}
			</Box>
			{continued && !compact && <Text dimColor>│</Text>}
		</>
	);
}

export function QuestionTree({
	rounds,
	compact = false,
}: {
	rounds: QuestionRound[];
	compact?: boolean;
}) {
	return (
		<Box flexDirection="column" flexShrink={0}>
			{!compact && <Text dimColor>│</Text>}
			{rounds.map((round, index) => (
				<QuestionSection
					key={`${index}:${round.title}`}
					{...round}
					continued={index < rounds.length - 1}
					compact={compact}
				/>
			))}
		</Box>
	);
}

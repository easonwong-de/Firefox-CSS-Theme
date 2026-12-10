import { Box, Text } from "ink";
import stringWidth from "string-width";

import { targetLabels } from "../../lib/stylesheets.js";
import type { ThemeRow } from "../../lib/themes.js";
import type { StyleTarget } from "../../types.js";
import { HintLine } from "../components/Hint.js";
import { palette, terminalText } from "../lib/layout.js";
import type { KeyHintItem } from "../types.js";

export function ThemePanel({
	target,
	visibleThemes,
	highlightedIndex,
	expanded,
	hints,
	details,
	detailRows,
	offset,
	width,
	contentWidth,
	paddingY,
	headingSpacing,
	detailSpacing,
	shortcutSpacing,
}: {
	target: StyleTarget;
	visibleThemes: ThemeRow[];
	highlightedIndex: number;
	expanded: boolean;
	hints: KeyHintItem[];
	details: [string, string][];
	detailRows: number;
	offset: number;
	width: number;
	contentWidth: number;
	paddingY: number;
	headingSpacing: number;
	detailSpacing: number;
	shortcutSpacing: number;
}) {
	const tabs = (["chrome", "content"] as const).map((tab) => ({
		target: tab,
		label: tab === target ? `[${targetLabels[tab]}]` : targetLabels[tab],
	}));
	const borderStart = "┌─ [←] ";
	const borderEnd = " [→] ";
	const rule = "─".repeat(
		Math.max(
			0,
			width -
				stringWidth(
					borderStart +
						tabs.map(({ label }) => label).join(" ") +
						borderEnd +
						"┐",
				),
		),
	);

	return (
		<Box flexDirection="column" flexShrink={0}>
			<Text bold>Installed themes</Text>
			<Box
				width={width}
				flexDirection="column"
				marginTop={headingSpacing}
			>
				<Text wrap="truncate-end">
					<Text dimColor>{borderStart}</Text>
					{tabs.map(({ target: tab, label }, index) => (
						<Text
							key={tab}
							bold={tab === target}
							color={tab === target ? palette.accent : undefined}
							dimColor={tab !== target}
						>
							{index ? " " : ""}
							{label}
						</Text>
					))}
					<Text dimColor>
						{borderEnd}
						{rule}┐
					</Text>
				</Text>
				<Box
					borderStyle="single"
					borderTop={false}
					borderDimColor
					flexDirection="column"
					paddingX={2}
					paddingY={paddingY}
				>
					{visibleThemes.length === 0 && (
						<Text dimColor>No themes in this tab.</Text>
					)}
					{visibleThemes.map(({ entry, binding }, index) => {
						const highlighted = index === highlightedIndex;
						return (
							<Box
								key={entry.id}
								flexDirection="column"
								flexShrink={0}
								aria-role="menuitem"
								aria-state={{
									selected: highlighted,
									expanded: highlighted && expanded,
								}}
							>
								<Text
									bold={highlighted}
									color={
										highlighted ? palette.accent : undefined
									}
									wrap="truncate-end"
								>
									{highlighted ? "> " : "  "}
									{terminalText(entry.name)}
									{!binding.enabled && (
										<Text dimColor> (disabled)</Text>
									)}
								</Text>
								{highlighted && detailRows > 0 && (
									<Box
										flexDirection="column"
										marginY={detailSpacing}
									>
										<ThemeDetails
											details={details}
											rows={detailRows}
											offset={offset}
											width={contentWidth}
										/>
									</Box>
								)}
							</Box>
						);
					})}
					{hints.length > 0 && (
						<Box flexDirection="column" marginTop={shortcutSpacing}>
							<HintLine
								width={contentWidth}
								items={hints}
								spacing=" "
							/>
						</Box>
					)}
				</Box>
			</Box>
		</Box>
	);
}

function ThemeDetails({
	details,
	rows,
	offset,
	width,
}: {
	details: Array<[string, string]>;
	rows: number;
	offset: number;
	width: number;
}) {
	return details.slice(offset, offset + rows).map(([label, value], index) => {
		const page =
			index === rows - 1 && details.length > rows
				? offset + rows < details.length
					? "[PgDn]"
					: "[PgUp]"
				: "";
		return (
			<Box key={label} paddingLeft={4} gap={1}>
				<Box width={width - 4 - (page ? stringWidth(page) + 1 : 0)}>
					<Text wrap="truncate-end">
						<Text dimColor>{label}: </Text>
						{terminalText(value)}
					</Text>
				</Box>
				{page && (
					<Text dimColor wrap="truncate-end">
						{page}
					</Text>
				)}
			</Box>
		);
	});
}

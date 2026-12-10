import { Box, Text } from "ink";
import type { ReactNode } from "react";
import stringWidth from "string-width";

import type { BusyState } from "../lib/feedback.js";
import {
	framePadding,
	isTerminalTooSmall,
	minimumTerminal,
	palette,
	terminalText,
	workspaceInset,
} from "../lib/layout.js";
import type { KeyHintItem } from "../types.js";
import { HintLine } from "./Hint.js";

export interface Notice {
	type: "info" | "error" | "busy" | "warning";
	text: string;
}

export function Workspace({
	columns,
	rows,
	version,
	location,
	profile,
	notice,
	busy,
	navigation,
	actions = [],
	locationGap,
	children,
}: {
	columns: number;
	rows: number;
	version: string;
	location?: string;
	profile?: string;
	notice?: Notice | null;
	busy?: BusyState | null;
	navigation: KeyHintItem[];
	actions?: KeyHintItem[];
	locationGap?: number;
	children: ReactNode;
}) {
	if (busy) {
		navigation = busy.cancel
			? [{ key: "Esc", label: busy.cancelLabel ?? "Cancel" }]
			: [];
		actions = busy.cancel ? [{ key: "Ctrl+C", label: "Cancel" }] : [];
	}
	const inset = workspaceInset(columns);
	const padding = framePadding(rows);
	const width = Math.max(1, columns - inset * 2);
	const banner = `firefox-css-theme v${version}`;
	const divider = <Text dimColor>{"─".repeat(width)}</Text>;
	const tooSmall = isTerminalTooSmall(columns, rows);
	const profileWidth = Math.max(1, width - stringWidth(banner) - 2);
	const profileContext = profile ? (
		<Box maxWidth={profileWidth} minWidth={0}>
			<Text dimColor wrap="truncate-end">
				Profile: {terminalText(profile)}
			</Text>
		</Box>
	) : null;

	return (
		<Box
			maxHeight={Math.max(1, rows - 1)}
			flexDirection="column"
			paddingX={inset}
		>
			<Box flexDirection="column" flexShrink={0}>
				<Box justifyContent="space-between">
					<Text bold color={palette.accent} wrap="truncate-end">
						firefox-css-theme <Text dimColor>v{version}</Text>
					</Text>
					{!tooSmall && profileContext}
				</Box>
				{!tooSmall && divider}
			</Box>
			{tooSmall ? (
				<Box flexDirection="column" marginTop={rows > 4 ? 1 : 0}>
					<Text color={palette.warning}>
						Resize to at least {minimumTerminal.columns} ×{" "}
						{minimumTerminal.rows}.
					</Text>
					<Text dimColor>Esc or Ctrl+C quits.</Text>
				</Box>
			) : (
				<>
					<Box
						flexGrow={1}
						flexShrink={1}
						minHeight={1}
						flexDirection="column"
						overflow="hidden"
						paddingTop={padding}
					>
						{location && (
							<Box
								flexShrink={0}
								marginBottom={locationGap ?? padding}
							>
								<Text bold wrap="truncate-end">
									{terminalText(location)}
								</Text>
							</Box>
						)}
						{children}
					</Box>
					<Box
						flexDirection="column"
						flexShrink={0}
						paddingTop={padding}
					>
						{notice && (
							<Text
								wrap="truncate-end"
								color={
									notice?.type === "error"
										? palette.error
										: notice.type === "busy" ||
											  notice.type === "warning"
											? palette.warning
											: palette.ok
								}
							>
								{`${notice.type === "error" ? "Error · " : ""}${terminalText(notice.text)}`}
							</Text>
						)}
					</Box>
					<Box flexDirection="column" flexShrink={0}>
						{divider}
						{(navigation.length > 0 || actions.length > 0) && (
							<HintLine
								width={width}
								items={navigation}
								actions={actions}
							/>
						)}
					</Box>
				</>
			)}
		</Box>
	);
}

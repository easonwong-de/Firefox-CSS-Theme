import { Box, Text, useInput } from "ink";
import type React from "react";

import { KeyHints } from "../components/KeyHints.js";
import type { KeyHintItem } from "../types.js";
import { countLines } from "../utils.js";

/** Renders the unified source selection and inline input wizard view. */
export function WizardView({
	mode,
	cursor,
	githubInput,
	urlInput,
	localInput,
	inlineCssInput,
	blocked,
	onCursorChange,
	onGithubChange,
	onUrlChange,
	onLocalChange,
	onInlineCssChange,
	onOpenEditor,
	onSubmitSource,
	onSubmitInline,
	onError,
	onBack,
}: {
	mode: "install" | "add";
	cursor: number;
	githubInput: string;
	urlInput: string;
	localInput: string;
	inlineCssInput: string;
	blocked: boolean;
	onCursorChange: (next: number) => void;
	onGithubChange: (next: string) => void;
	onUrlChange: (next: string) => void;
	onLocalChange: (next: string) => void;
	onInlineCssChange: (next: string) => void;
	onOpenEditor: () => void;
	onSubmitSource: (source: string) => void;
	onSubmitInline: (css: string) => void;
	onError: (msg: string) => void;
	onBack: () => void;
}): React.JSX.Element {
	useInput(
		(input, key) => {
			if (key.escape) {
				onBack();
			} else if (key.upArrow) {
				onCursorChange(cursor > 0 ? cursor - 1 : 3);
			} else if (key.downArrow) {
				onCursorChange(cursor < 3 ? cursor + 1 : 0);
			} else if (cursor === 3) {
				if (input === "o") {
					onOpenEditor();
				} else if (key.ctrl && input === "u") {
					onInlineCssChange("");
				} else if (key.return) {
					const trimmed = inlineCssInput.trim();
					if (!trimmed) {
						onError("CSS cannot be empty.");
					} else {
						onSubmitInline(trimmed);
					}
				}
			} else {
				const currentVal =
					cursor === 0
						? githubInput
						: cursor === 1
							? urlInput
							: localInput;
				const setCurrentVal =
					cursor === 0
						? onGithubChange
						: cursor === 1
							? onUrlChange
							: onLocalChange;

				if (key.return) {
					const trimmed = currentVal.trim();
					if (!trimmed) {
						onError("Input cannot be empty.");
					} else {
						onSubmitSource(trimmed);
					}
				} else if (key.backspace || key.delete) {
					setCurrentVal(currentVal.slice(0, -1));
				} else if (key.ctrl && input === "u") {
					setCurrentVal("");
				} else if (!key.ctrl && !key.meta && input.length > 0) {
					setCurrentVal(currentVal + input);
				}
			}
		},
		{ isActive: !blocked },
	);

	const inlineLineCount = countLines(inlineCssInput);
	const rows = [
		{ label: "GitHub", value: githubInput, placeholder: "owner/repo" },
		{
			label: "URL",
			value: urlInput,
			placeholder: "https://gist.github.com/owner/id",
		},
		{ label: "Local file", value: localInput, placeholder: process.cwd() },
	];
	const hints: KeyHintItem[] = [{ key: "↑/↓", label: "Move" }];
	if (cursor === 3) {
		hints.push({ key: "o", label: "Open editor" });
		if (inlineCssInput.trim().length > 0) {
			hints.push({ key: "Enter", label: "Submit" });
		}
		if (inlineCssInput.length > 0) {
			hints.push({ key: "Ctrl+U", label: "Clear" });
		}
	} else {
		const activeVal = rows[cursor]?.value ?? "";
		if (activeVal.trim().length > 0) {
			hints.push({ key: "Enter", label: "Submit" });
		}
		if (activeVal.length > 0) {
			hints.push({ key: "Ctrl+U", label: "Clear" });
		}
	}
	hints.push({ key: "Esc", label: "Back" });

	return (
		<Box flexDirection="column">
			<Text bold>
				{mode === "install" ? "Install a theme" : "Apply a patch"}
			</Text>
			<Box flexDirection="column" marginTop={1}>
				{rows.map((row, idx) => {
					const selected = idx === cursor;
					return (
						<Text
							key={row.label}
							color={selected ? "cyan" : undefined}
						>
							{selected ? "> " : "  "}
							{row.label}
							{selected ? (
								<>
									:{" "}
									{row.value.length > 0 ? (
										<Text>{row.value}</Text>
									) : (
										<Text dimColor>{row.placeholder}</Text>
									)}
								</>
							) : row.value.length > 0 && idx !== 2 ? (
								<Text dimColor>: {row.value}</Text>
							) : null}
						</Text>
					);
				})}
				<Text color={cursor === 3 ? "cyan" : undefined}>
					{cursor === 3 ? "> " : "  "}
					Inline CSS (write in...){" "}
					<Text dimColor>
						{inlineLineCount}{" "}
						{inlineLineCount === 1 ? "line" : "lines"}
					</Text>
				</Text>
			</Box>
			<KeyHints rows={[hints]} blocked={blocked} />
		</Box>
	);
}

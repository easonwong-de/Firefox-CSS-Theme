import { Box, Text, useInput } from "ink";
import type React from "react";

import type {
	InstalledThemeEntry,
	StyleTarget,
	TargetBinding,
} from "../../types.js";
import { KeyHints } from "../components/KeyHints.js";
import type { KeyHintItem } from "../types.js";
import { formatDate } from "../utils.js";

/** Renders the theme detail view with button-based actions. */
export function ThemeDetailView({
	activeTab,
	entry,
	binding,
	index,
	total,
	blocked,
	cancelLabel,
	onToggle,
	onMove,
	onUpdate,
	onPreview,
	onRemove,
	onBack,
	onQuit,
}: {
	activeTab: StyleTarget;
	entry: InstalledThemeEntry;
	binding: TargetBinding;
	index: number;
	total: number;
	blocked: boolean;
	cancelLabel: string;
	onToggle: () => void;
	onMove: (direction: "up" | "down") => void;
	onUpdate: () => void;
	onPreview: () => void;
	onRemove: () => void;
	onBack: () => void;
	onQuit: () => void;
}): React.JSX.Element {
	const isRemote = Boolean(
		entry.source.type === "remote" && entry.source.repo,
	);

	useInput(
		(input, key) => {
			if (key.escape) {
				onBack();
			} else if (input === "q") {
				onQuit();
			} else if (input === " ") {
				onToggle();
			} else if (input === "[" && index > 0) {
				onMove("up");
			} else if (input === "]" && index < total - 1) {
				onMove("down");
			} else if (input === "u" && isRemote) {
				onUpdate();
			} else if (input === "p") {
				onPreview();
			} else if (input === "r") {
				onRemove();
			}
		},
		{ isActive: !blocked },
	);

	const buttons: KeyHintItem[] = [
		{ key: "Space", label: binding.enabled ? "Disable" : "Enable" },
	];
	if (index > 0) buttons.push({ key: "[", label: "Move up" });
	if (index < total - 1) buttons.push({ key: "]", label: "Move down" });
	if (isRemote) buttons.push({ key: "u", label: "Update" });
	buttons.push(
		{ key: "p", label: "Preview" },
		{ key: "r", label: "Remove" },
		{ key: "Esc", label: "Back" },
		{ key: "q", label: "Quit" },
	);

	return (
		<Box flexDirection="column">
			<Text bold>{entry.name}</Text>
			<Box flexDirection="column" marginTop={1}>
				<Text>
					<Text color="gray">Target: </Text>
					{activeTab === "chrome" ? "userChrome" : "userContent"}
				</Text>
				<Text>
					<Text color="gray">Status: </Text>
					<Text color={binding.enabled ? "green" : "yellow"}>
						{binding.enabled ? "Enabled" : "Disabled"}
					</Text>
				</Text>
				<Text>
					<Text color="gray">Source: </Text>
					{entry.source.type} ({entry.source.protocol})
				</Text>
				{entry.source.repoUrl && (
					<Text>
						<Text color="gray">Repo: </Text>
						<Text color="blue">{entry.source.repoUrl}</Text>
					</Text>
				)}
				{entry.source.ref && (
					<Text>
						<Text color="gray">Ref: </Text>
						{entry.source.ref}
						{entry.source.commit
							? ` (${entry.source.commit.slice(0, 7)})`
							: ""}
					</Text>
				)}
				{entry.source.variant && (
					<Text>
						<Text color="gray">Variant: </Text>
						{entry.source.variant}
					</Text>
				)}
				{entry.source.localPath && (
					<Text>
						<Text color="gray">Path: </Text>
						{entry.source.localPath}
					</Text>
				)}
				{!entry.source.localPath && !entry.source.repoUrl && (
					<Text>
						<Text color="gray">File: </Text>
						{binding.entryFile}
					</Text>
				)}
				<Text>
					<Text color="gray">Installed: </Text>
					{formatDate(entry.installedAt)}
				</Text>
				<Text>
					<Text color="gray">Updated: </Text>
					{formatDate(entry.updatedAt)}
				</Text>
			</Box>

			<KeyHints
				rows={[buttons]}
				blocked={blocked}
				cancelLabel={cancelLabel}
			/>
		</Box>
	);
}

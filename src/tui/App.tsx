import { render, useWindowSize } from "ink";
import { useState } from "react";

import type { ProfileInfo } from "../types.js";
import { type Notice } from "./components/Workspace.js";
import { useFeedback } from "./hooks/feedback.js";
import { useInstall } from "./hooks/install.js";
import { useNavigationKeys } from "./hooks/navigation.js";
import { useProfiles } from "./hooks/profiles.js";
import { useThemes } from "./hooks/themes.js";
import { isTerminalTooSmall } from "./lib/layout.js";
import { startPreview } from "./lib/preview.js";
import { ManageFilesScreen } from "./screens/Files.js";
import { HelpScreen } from "./screens/Help.js";
import { InstallScreen } from "./screens/Install.js";
import { OverviewScreen } from "./screens/Overview.js";
import { PreviewSetupScreen } from "./screens/PreviewSetup.js";
import { ProfilesScreen } from "./screens/Profiles.js";
import { RemoveThemeScreen } from "./screens/Remove.js";
import { RenameThemeScreen } from "./screens/Rename.js";
import {
	isInstallScreen,
	type ScreenFrame,
	type ScreenState,
} from "./types.js";

function TuiApp({ version }: { version: string }) {
	const { columns, rows } = useWindowSize();
	const picker = useProfiles();
	const profile = picker.activeProfile;
	const [screen, setScreen] = useState<ScreenState>({
		name: "profile-select",
	});
	const { busy, status, feedback } = useFeedback(picker.discoveryError);

	function navigate(next: ScreenState): void {
		feedback.clearStatus();
		setScreen(next);
	}

	const themes = useThemes(profile, feedback, () =>
		setScreen({ name: "list" }),
	);
	const install = useInstall({
		profile,
		feedback,
		navigate,
		focusEntry: themes.focusEntry,
		refreshManifest: themes.refreshManifest,
		showOverview: () => {
			themes.selectFocus("themes");
			setScreen({ name: "list" });
		},
	});

	function openProfile(profile: ProfileInfo): void {
		try {
			const manifest = picker.open(profile);
			feedback.clearStatus();
			if (manifest) themes.showThemes(manifest);
			else setScreen({ name: "unmanaged-prompt" });
		} catch (error) {
			feedback.reportError(`open "${profile.name}"`, error);
		}
	}

	function goBack(): void {
		if (isInstallScreen(screen.name)) {
			install.goBack(screen.name);
		} else if (screen.name === "help") {
			setScreen(screen.from);
		} else if (
			screen.name === "confirm-remove" ||
			screen.name === "rename" ||
			screen.name === "preview-setup"
		) {
			navigate({ name: "list" });
		} else if (
			screen.name === "list" ||
			screen.name === "unmanaged-prompt"
		) {
			picker.close();
			navigate({ name: "profile-select" });
		}
	}

	const tooSmall = isTerminalTooSmall(columns, rows);
	useNavigationKeys({
		screen,
		setScreen,
		busy,
		tooSmall,
		expanded: Boolean(themes.expandedThemeId),
		editing:
			screen.name === "wizard-css" ||
			(screen.name === "wizard-input" && install.sourceFieldOpen) ||
			screen.name === "rename",
		closeDetails: () => themes.setExpandedThemeId(undefined),
		goBack,
	});

	const notice: Notice | null = busy
		? { type: "busy", text: busy.text }
		: install.sourceError
			? { type: "error", text: install.sourceError }
			: (status ??
				(screen.name === "wizard-confirm-replace"
					? {
							type: "warning",
							text: "Overwrites all existing themes across both tabs.",
						}
					: null));
	const frame: ScreenFrame = {
		columns,
		rows,
		version,
		profile: profile?.name,
		notice,
		busy,
		active: !busy && !tooSmall,
	};

	if (screen.name === "profile-select")
		return (
			<ProfilesScreen
				frame={frame}
				picker={picker}
				openProfile={openProfile}
			/>
		);
	if (screen.name === "help") return <HelpScreen frame={frame} />;
	if (isInstallScreen(screen.name))
		return (
			<InstallScreen
				frame={frame}
				name={screen.name}
				workflow={install}
			/>
		);
	if (screen.name === "unmanaged-prompt") {
		return (
			<ManageFilesScreen
				frame={frame}
				themes={themes}
				cursor={picker.unmanagedCursor}
				onCursor={picker.setUnmanagedCursor}
				report={feedback.report}
			/>
		);
	}
	if (screen.name === "confirm-remove") {
		const item = themes.tabItems.find(
			({ entry }) => entry.id === screen.themeId,
		);
		if (item && profile)
			return (
				<RemoveThemeScreen
					frame={frame}
					item={item}
					profilePath={profile.path}
					onRemove={(removal) =>
						themes.removeTheme(
							screen.themeId,
							item.entry.name,
							removal,
						)
					}
					onCancel={goBack}
				/>
			);
	}
	if (screen.name === "preview-setup" && profile)
		return (
			<PreviewSetupScreen
				frame={frame}
				onPreview={(atbc) => {
					setScreen({ name: "list" });
					void startPreview(profile.path, feedback, atbc);
				}}
			/>
		);
	if (screen.name === "rename") {
		const item = themes.tabItems.find(
			({ entry }) => entry.id === screen.themeId,
		);
		if (item)
			return (
				<RenameThemeScreen
					frame={frame}
					entry={item.entry}
					onRename={(name) => themes.renameTheme(item.entry, name)}
				/>
			);
	}
	return (
		profile && (
			<OverviewScreen
				frame={frame}
				themes={themes}
				profile={profile}
				onInstall={install.openWizard}
				onPreviewTheme={() => install.openWizard("preview")}
				feedback={feedback}
				onRemove={(themeId) =>
					navigate({ name: "confirm-remove", themeId })
				}
				onRename={(themeId) => navigate({ name: "rename", themeId })}
				onPreviewSetup={() => navigate({ name: "preview-setup" })}
			/>
		)
	);
}

/** Launches the interactive Ink TUI for managing Firefox CSS themes. */
export async function startTui(version: string): Promise<void> {
	const instance = render(<TuiApp version={version} />, {
		exitOnCtrlC: false,
		kittyKeyboard: { mode: "auto" },
	});
	await instance.waitUntilExit();
}

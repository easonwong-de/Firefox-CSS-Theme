import { render, useWindowSize } from "ink";
import { useState } from "react";

import type { ProfileInfo } from "../types.js";
import { type Notice } from "./components/Workspace.js";
import { useFeedback } from "./hooks/useFeedback.js";
import { useInstall } from "./hooks/useInstall.js";
import { useNavigationKeys } from "./hooks/useNavigationKeys.js";
import { useProfiles } from "./hooks/useProfiles.js";
import { useThemes } from "./hooks/useThemes.js";
import { minimumTerminal } from "./lib/layout.js";
import { HelpScreen } from "./screens/Help.js";
import { InstallScreen } from "./screens/InstallScreen.js";
import { ManageFilesScreen } from "./screens/ManageFiles.js";
import { OverviewScreen } from "./screens/Overview.js";
import { ProfilesScreen } from "./screens/Profiles.js";
import { RemoveThemeScreen } from "./screens/RemoveTheme.js";
import type { ScreenFrame } from "./screens/types.js";
import { isInstallScreen, type ScreenState } from "./types.js";

function TuiApp({ version }: { version: string }) {
	const { columns, rows } = useWindowSize();
	const picker = useProfiles();
	const profile = picker.activeProfile;
	const [screen, setScreen] = useState<ScreenState>({
		name: "profile-select",
	});
	const [confirmCursor, setConfirmCursor] = useState(1);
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
		activeTab: themes.activeTab,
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
		} else if (screen.name === "confirm-erase") {
			navigate({ name: "unmanaged-prompt" });
		} else if (screen.name === "confirm-remove") {
			navigate({ name: "list" });
		} else if (
			screen.name === "list" ||
			screen.name === "unmanaged-prompt"
		) {
			picker.close();
			navigate({ name: "profile-select" });
		}
	}

	const tooSmall =
		columns < minimumTerminal.columns || rows < minimumTerminal.rows;
	useNavigationKeys({
		screen,
		setScreen,
		busy,
		tooSmall,
		expanded: Boolean(themes.expandedThemeId),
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
							text: "Replaces all files in chrome/ across both tabs.",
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
	if (screen.name === "unmanaged-prompt" || screen.name === "confirm-erase") {
		const confirming = screen.name === "confirm-erase";
		return (
			<ManageFilesScreen
				frame={frame}
				themes={themes}
				confirming={confirming}
				cursor={confirming ? confirmCursor : picker.unmanagedCursor}
				onCursor={
					confirming ? setConfirmCursor : picker.setUnmanagedCursor
				}
				onReview={() => {
					setConfirmCursor(1);
					navigate({ name: "confirm-erase" });
				}}
				onCancel={goBack}
				report={feedback.report}
			/>
		);
	}
	if (screen.name === "confirm-remove") {
		const item = themes.tabItems.find(
			({ entry }) => entry.id === screen.themeId,
		);
		if (item)
			return (
				<RemoveThemeScreen
					frame={frame}
					item={item}
					profilePath={profile?.path}
					target={themes.activeTab}
					cursor={confirmCursor}
					onCursor={setConfirmCursor}
					onRemove={() =>
						themes.removeTheme(screen.themeId, item.entry.name)
					}
					onCancel={goBack}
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
				feedback={feedback}
				onRemove={(themeId) => {
					setConfirmCursor(1);
					navigate({ name: "confirm-remove", themeId });
				}}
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

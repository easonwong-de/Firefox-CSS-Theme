import { readFileSync, rmSync } from "node:fs";

import {
	Box,
	render,
	Text,
	useApp,
	useCursor,
	useInput,
	useWindowSize,
} from "ink";
import React, { useCallback, useEffect, useRef, useState } from "react";

import { preparePreviewProfileDir } from "../commands/preview.js";
import { firefoxManager } from "../lib/firefox.js";
import { listProfiles } from "../lib/profiles.js";
import {
	resolveRemoteUpdatePayload,
	resolveThemeInput,
} from "../theme-protocols.js";
import {
	adoptUnmanagedChrome,
	applyThemePayload,
	ensureEmptyManifest,
	eraseChromeDir,
	getThemesForTarget,
	inspectChromeDir,
	moveTargetOrder,
	readMetaManifest,
	removeThemeTarget,
	replaceThemePayloadInPlace,
	setTargetEnabled,
} from "../theme-store.js";
import type {
	InstalledThemeEntry,
	ProfileInfo,
	StyleTarget,
	ThemeMetaManifest,
} from "../types.js";
import { ChoiceScreenView } from "./screens/ChoiceScreenView.js";
import { ProfileSelectView } from "./screens/ProfileSelectView.js";
import { ThemeDetailView } from "./screens/ThemeDetailView.js";
import { ThemeListView } from "./screens/ThemeListView.js";
import { WizardTextAreaView } from "./screens/WizardTextAreaView.js";
import { WizardView } from "./screens/WizardView.js";
import type { ScreenState } from "./types.js";
import { countActiveThemes } from "./utils.js";

const pkgVersion = (
	JSON.parse(
		readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
	) as { version: string }
).version;

function TuiApp(): React.JSX.Element {
	const { exit } = useApp();
	const { setCursorPosition } = useCursor();
	const { columns } = useWindowSize();
	const [profiles] = useState<ProfileInfo[]>(() => listProfiles());
	const [activeCounts, setActiveCounts] = useState<Record<string, number>>(
		() =>
			Object.fromEntries(
				profiles.map((p) => [p.name, countActiveThemes(p.path)]),
			),
	);
	const [profileCursor, setProfileCursor] = useState<number>(() => {
		const idx = profiles.findIndex((p) => p.isDefault);
		return idx >= 0 ? idx : 0;
	});
	const [activeProfile, setActiveProfile] = useState<ProfileInfo | null>(
		null,
	);
	const [manifest, setManifest] = useState<ThemeMetaManifest | null>(null);
	const [activeTab, setActiveTab] = useState<StyleTarget>("chrome");
	const [listCursor, setListCursor] = useState<number>(0);
	const [unmanagedCursor, setUnmanagedCursor] = useState<number>(0);
	const [confirmCursor, setConfirmCursor] = useState<number>(1);
	const [wizardCursor, setWizardCursor] = useState<number>(0);
	const [wizardTargetCursor, setWizardTargetCursor] = useState<number>(0);
	const [githubInput, setGithubInput] = useState<string>("");
	const [urlInput, setUrlInput] = useState<string>("");
	const [localInput, setLocalInput] = useState<string>(() => process.cwd());
	const [inlineCssInput, setInlineCssInput] = useState<string>("");
	const [busyMsg, setBusyMsg] = useState<string | null>(null);
	const [statusMsg, setStatusMsg] = useState<{
		type: "info" | "error";
		text: string;
	} | null>(null);
	const activeOpRef = useRef<number>(0);
	const previewDirRef = useRef<string | null>(null);
	const isPreviewingRef = useRef<boolean>(false);
	const [screen, setScreen] = useState<ScreenState>({
		name: "profile-select",
	});

	useEffect(() => {
		if (!statusMsg) return;
		const timer = setTimeout(() => setStatusMsg(null), 3500);
		return () => clearTimeout(timer);
	}, [statusMsg]);

	const tabItems = manifest ? getThemesForTarget(manifest, activeTab) : [];

	useEffect(() => {
		if (tabItems.length === 0 && listCursor !== 0) {
			setListCursor(0);
		} else if (tabItems.length > 0 && listCursor >= tabItems.length) {
			setListCursor(tabItems.length - 1);
		}
	}, [tabItems.length, listCursor]);

	const returnToProfiles = useCallback((): void => {
		setActiveCounts(
			Object.fromEntries(
				profiles.map((p) => [p.name, countActiveThemes(p.path)]),
			),
		);
		setScreen({ name: "profile-select" });
	}, [profiles]);

	const openWizard = useCallback((mode: "install" | "add"): void => {
		setWizardCursor(0);
		setGithubInput("");
		setUrlInput("");
		setLocalInput(process.cwd());
		setInlineCssInput("");
		setScreen({ name: "wizard", mode: mode });
	}, []);

	const loadProfileIntoView = useCallback((profile: ProfileInfo): void => {
		setActiveProfile(profile);
		const { state } = inspectChromeDir(profile.path);
		if (state === "unmanaged") {
			setUnmanagedCursor(0);
			setScreen({ name: "unmanaged-prompt" });
			return;
		}
		setManifest(
			state === "managed"
				? readMetaManifest(profile.path)
				: ensureEmptyManifest(profile.path),
		);
		setListCursor(0);
		setScreen({ name: "list" });
	}, []);

	const runApplyFlow = useCallback(
		async (
			mode: "install" | "add",
			source?: string,
			css?: string,
			target?: StyleTarget,
		): Promise<void> => {
			if (!activeProfile) return;
			const opId = ++activeOpRef.current;
			setStatusMsg(null);
			setBusyMsg(
				mode === "install"
					? "Installing theme..."
					: "Applying patch...",
			);
			try {
				const payload = await resolveThemeInput({
					source: source,
					css: css,
					target: target,
				});
				try {
					if (activeOpRef.current !== opId) return;
					const { manifest: nextManifest, entry } = applyThemePayload(
						activeProfile.path,
						payload,
						mode,
					);
					setManifest(nextManifest);
					if (target) {
						setActiveTab(target);
					} else if (!entry.targets.chrome && entry.targets.content) {
						setActiveTab("content");
					}
					const warningSuffix =
						payload.warnings.length > 0
							? ` (${payload.warnings.join("; ")})`
							: "";
					setBusyMsg(null);
					setStatusMsg({
						type: "info",
						text: `${mode === "install" ? "Installed" : "Applied"} "${entry.name}".${warningSuffix}`,
					});
					setListCursor(0);
					setScreen({ name: "list" });
				} finally {
					payload.cleanup();
				}
			} catch (error) {
				if (activeOpRef.current !== opId) return;
				setBusyMsg(null);
				setStatusMsg({
					type: "error",
					text:
						error instanceof Error ? error.message : String(error),
				});
				setScreen({ name: "wizard", mode: mode });
			}
		},
		[activeProfile],
	);

	const submitSourceOrConfirm = useCallback(
		(
			mode: "install" | "add",
			source?: string,
			css?: string,
			target?: StyleTarget,
		): void => {
			if (mode === "install" && manifest && manifest.themes.length > 0) {
				setConfirmCursor(1);
				setScreen({
					name: "wizard-confirm-replace",
					source: source,
					css: css,
					target: target,
				});
				return;
			}
			void runApplyFlow(mode, source, css, target);
		},
		[manifest, runApplyFlow],
	);

	const runUpdateTheme = useCallback(
		async (theme?: InstalledThemeEntry): Promise<void> => {
			if (!activeProfile || !manifest) return;
			const targets = theme
				? [theme]
				: manifest.themes.filter(
						(item) =>
							item.source.type === "remote" && item.source.repo,
					);
			if (targets.length === 0) {
				setStatusMsg({
					type: "info",
					text: "No remote themes to update.",
				});
				return;
			}
			const opId = ++activeOpRef.current;
			setStatusMsg(null);
			setBusyMsg("Updating...");
			let updatedCount = 0;
			try {
				for (const item of targets) {
					if (activeOpRef.current !== opId) return;
					if (item.source.type !== "remote" || !item.source.repo)
						continue;
					const preferredTarget: StyleTarget =
						!item.targets.chrome && item.targets.content
							? "content"
							: "chrome";
					const payload = await resolveRemoteUpdatePayload(
						item.source,
						preferredTarget,
					);
					try {
						if (activeOpRef.current !== opId) return;
						replaceThemePayloadInPlace(
							activeProfile.path,
							item.id,
							payload,
						);
						updatedCount += 1;
					} finally {
						payload.cleanup();
					}
				}
				if (activeOpRef.current !== opId) return;
				setManifest(readMetaManifest(activeProfile.path));
				setBusyMsg(null);
				setStatusMsg({
					type: "info",
					text: `Updated ${updatedCount} theme(s).`,
				});
			} catch (error) {
				if (activeOpRef.current !== opId) return;
				setBusyMsg(null);
				setStatusMsg({
					type: "error",
					text:
						error instanceof Error ? error.message : String(error),
				});
			}
		},
		[activeProfile, manifest],
	);

	const stopPreview = useCallback(async (): Promise<void> => {
		const dir = previewDirRef.current;
		if (!isPreviewingRef.current && !dir) return;
		isPreviewingRef.current = false;
		previewDirRef.current = null;
		await firefoxManager.terminateBrowser().catch(() => {});
		if (dir) rmSync(dir, { recursive: true, force: true });
		setBusyMsg(null);
	}, []);

	const startPreview = useCallback(async (): Promise<void> => {
		if (!activeProfile) return;
		const opId = ++activeOpRef.current;
		const tempDir = preparePreviewProfileDir(activeProfile.path);
		previewDirRef.current = tempDir;
		isPreviewingRef.current = true;
		setStatusMsg(null);
		setBusyMsg("Previewing in temporary Firefox... (Esc to stop)");

		try {
			await firefoxManager.initialiseBrowser(
				undefined,
				undefined,
				false,
				false,
				tempDir,
			);
			if (activeOpRef.current !== opId || !isPreviewingRef.current) {
				await stopPreview();
				return;
			}
			void firefoxManager.waitForWindowClose().then(() => {
				if (activeOpRef.current === opId) void stopPreview();
			});
		} catch (error) {
			await stopPreview();
			if (activeOpRef.current === opId) {
				setStatusMsg({
					type: "error",
					text:
						error instanceof Error ? error.message : String(error),
				});
			}
		}
	}, [activeProfile, stopPreview]);

	useInput((input, key) => {
		if (key.ctrl && input === "c") {
			void stopPreview().finally(() => exit());
			return;
		}
		if (!busyMsg) return;
		if (input === "q") {
			void stopPreview().finally(() => exit());
		} else if (key.escape) {
			activeOpRef.current += 1;
			if (isPreviewingRef.current) {
				void stopPreview();
			} else {
				setBusyMsg(null);
			}
		}
	});

	if (!busyMsg && screen.name === "wizard" && wizardCursor < 3) {
		const rowDefs = [
			{ prefix: "> GitHub: ", val: githubInput },
			{ prefix: "> URL: ", val: urlInput },
			{ prefix: "> Local file: ", val: localInput },
		];
		const active = rowDefs[wizardCursor];
		if (active) {
			const contentWidth = Math.max(1, columns - 2);
			const rawCol = active.prefix.length + active.val.length;
			const wrappedLinesBefore = rowDefs
				.slice(0, wizardCursor)
				.reduce(
					(sum, r) =>
						sum +
						Math.max(
							1,
							Math.ceil(
								(r.prefix.length + r.val.length) / contentWidth,
							),
						),
					0,
				);
			setCursorPosition({
				x: 1 + (rawCol % contentWidth),
				y:
					7 +
					wrappedLinesBefore +
					Math.floor(rawCol / Math.max(1, contentWidth)),
			});
		}
	} else if (screen.name === "wizard-textarea") {
		const lines =
			inlineCssInput.length === 0 ? [""] : inlineCssInput.split(/\r?\n/);
		const gutterWidth = Math.max(2, String(lines.length).length);
		const lastLine = lines[lines.length - 1] ?? "";
		const contentWidth = Math.max(1, columns - 2);
		const rawCol = gutterWidth + 1 + lastLine.length;
		const linesBefore = lines
			.slice(0, -1)
			.reduce(
				(sum, line) =>
					sum +
					Math.max(
						1,
						Math.ceil(
							(gutterWidth + 1 + line.length) / contentWidth,
						),
					),
				0,
			);
		setCursorPosition({
			x: 1 + (rawCol % contentWidth),
			y: 7 + linesBefore + Math.floor(rawCol / contentWidth),
		});
	} else {
		setCursorPosition(undefined);
	}

	const cancelLabel = isPreviewingRef.current ? "Stop preview" : "Cancel";
	const detailIdx =
		screen.name === "detail" && manifest
			? tabItems.findIndex((item) => item.entry.id === screen.themeId)
			: -1;
	const detailItem = detailIdx !== -1 ? tabItems[detailIdx] : undefined;

	return (
		<Box flexDirection="column" padding={1}>
			<Box flexDirection="column" marginBottom={2}>
				<Text bold color="cyan">
					firefox-css-theme v{pkgVersion}
				</Text>
				{screen.name === "profile-select" ? (
					<Text dimColor>Select a Firefox profile</Text>
				) : activeProfile ? (
					<Text dimColor>
						Profile:{" "}
						<Text color="yellow">{activeProfile.name}</Text>
					</Text>
				) : null}
			</Box>

			{screen.name === "profile-select" ? (
				<ProfileSelectView
					profiles={profiles}
					cursor={profileCursor}
					activeCounts={activeCounts}
					onCursorChange={setProfileCursor}
					onSelect={loadProfileIntoView}
					onQuit={() => exit()}
				/>
			) : screen.name === "unmanaged-prompt" && activeProfile ? (
				<ChoiceScreenView
					title="Unmanaged files in chrome/"
					titleColor="yellow"
					options={['Save as "custom theme 0"', "Erase chrome/"]}
					cursor={unmanagedCursor}
					showQuit={true}
					onCursorChange={setUnmanagedCursor}
					onBack={returnToProfiles}
					onQuit={() => exit()}
					onConfirm={(idx) => {
						const next =
							idx === 0
								? adoptUnmanagedChrome(activeProfile.path)
								: eraseChromeDir(activeProfile.path);
						setManifest(next);
						setStatusMsg({
							type: "info",
							text:
								idx === 0
									? 'Saved as "custom theme 0".'
									: "Erased chrome directory.",
						});
						setScreen({ name: "list" });
					}}
				/>
			) : screen.name === "list" && manifest && activeProfile ? (
				<ThemeListView
					activeTab={activeTab}
					tabItems={tabItems}
					cursor={listCursor}
					blocked={Boolean(busyMsg)}
					cancelLabel={cancelLabel}
					onCursorChange={setListCursor}
					onSwitchTab={() => {
						setActiveTab((t) =>
							t === "chrome" ? "content" : "chrome",
						);
						setListCursor(0);
					}}
					onToggle={(entry, binding) => {
						setManifest(
							setTargetEnabled(
								activeProfile.path,
								entry.id,
								activeTab,
								!binding.enabled,
							),
						);
						setStatusMsg({
							type: "info",
							text: `${!binding.enabled ? "Enabled" : "Disabled"} "${entry.name}".`,
						});
					}}
					onMove={(entryId, dir) => {
						setManifest(
							moveTargetOrder(
								activeProfile.path,
								entryId,
								activeTab,
								dir,
							),
						);
						setListCursor((c) => (dir === "up" ? c - 1 : c + 1));
					}}
					onDetail={(themeId) =>
						setScreen({ name: "detail", themeId: themeId })
					}
					onInstall={() => openWizard("install")}
					onAdd={() => openWizard("add")}
					onPreview={() => void startPreview()}
					onUpdateAll={() => void runUpdateTheme()}
					onBack={returnToProfiles}
					onQuit={() => exit()}
				/>
			) : screen.name === "detail" && detailItem && activeProfile ? (
				<ThemeDetailView
					activeTab={activeTab}
					entry={detailItem.entry}
					binding={detailItem.binding}
					index={detailIdx}
					total={tabItems.length}
					blocked={Boolean(busyMsg)}
					cancelLabel={cancelLabel}
					onToggle={() => {
						const { entry, binding } = detailItem;
						setManifest(
							setTargetEnabled(
								activeProfile.path,
								entry.id,
								activeTab,
								!binding.enabled,
							),
						);
						setStatusMsg({
							type: "info",
							text: `${!binding.enabled ? "Enabled" : "Disabled"} "${entry.name}".`,
						});
					}}
					onMove={(dir) => {
						setManifest(
							moveTargetOrder(
								activeProfile.path,
								detailItem.entry.id,
								activeTab,
								dir,
							),
						);
						setListCursor(
							dir === "up" ? detailIdx - 1 : detailIdx + 1,
						);
					}}
					onUpdate={() => void runUpdateTheme(detailItem.entry)}
					onPreview={() => void startPreview()}
					onRemove={() => {
						setConfirmCursor(1);
						setScreen({
							name: "confirm-remove",
							themeId: detailItem.entry.id,
						});
					}}
					onBack={() => setScreen({ name: "list" })}
					onQuit={() => exit()}
				/>
			) : screen.name === "confirm-remove" && activeProfile ? (
				<ChoiceScreenView
					title={`Remove from ${activeTab === "chrome" ? "userChrome" : "userContent"}?`}
					titleColor="red"
					options={["Yes", "No"]}
					cursor={confirmCursor}
					onCursorChange={setConfirmCursor}
					onBack={() =>
						setScreen({ name: "detail", themeId: screen.themeId })
					}
					onConfirm={(idx) => {
						if (idx === 0) {
							setManifest(
								removeThemeTarget(
									activeProfile.path,
									screen.themeId,
									activeTab,
								).manifest,
							);
							setStatusMsg({
								type: "info",
								text: `Removed from ${activeTab === "chrome" ? "userChrome" : "userContent"}.`,
							});
							setScreen({ name: "list" });
						} else {
							setScreen({
								name: "detail",
								themeId: screen.themeId,
							});
						}
					}}
				/>
			) : screen.name === "wizard" ? (
				<WizardView
					mode={screen.mode}
					cursor={wizardCursor}
					githubInput={githubInput}
					urlInput={urlInput}
					localInput={localInput}
					inlineCssInput={inlineCssInput}
					blocked={Boolean(busyMsg)}
					onCursorChange={setWizardCursor}
					onGithubChange={setGithubInput}
					onUrlChange={setUrlInput}
					onLocalChange={setLocalInput}
					onInlineCssChange={setInlineCssInput}
					onOpenEditor={() =>
						setScreen({
							name: "wizard-textarea",
							mode: screen.mode,
						})
					}
					onSubmitSource={(val) =>
						submitSourceOrConfirm(screen.mode, val)
					}
					onSubmitInline={(css) => {
						setWizardTargetCursor(0);
						setScreen({
							name: "wizard-target",
							mode: screen.mode,
							css: css,
						});
					}}
					onError={(msg) =>
						setStatusMsg({ type: "error", text: msg })
					}
					onBack={() => setScreen({ name: "list" })}
				/>
			) : screen.name === "wizard-textarea" ? (
				<WizardTextAreaView
					value={inlineCssInput}
					onChange={setInlineCssInput}
					onClose={() =>
						setScreen({ name: "wizard", mode: screen.mode })
					}
				/>
			) : screen.name === "wizard-target" ? (
				<ChoiceScreenView
					title="Target"
					options={["userChrome.css", "userContent.css"]}
					cursor={wizardTargetCursor}
					blocked={Boolean(busyMsg)}
					onCursorChange={setWizardTargetCursor}
					onBack={() =>
						setScreen({ name: "wizard", mode: screen.mode })
					}
					onConfirm={(idx) =>
						submitSourceOrConfirm(
							screen.mode,
							undefined,
							screen.css,
							idx === 0 ? "chrome" : "content",
						)
					}
				/>
			) : screen.name === "wizard-confirm-replace" ? (
				<ChoiceScreenView
					title="Replace existing themes?"
					titleColor="yellow"
					options={["Yes", "No"]}
					cursor={confirmCursor}
					blocked={Boolean(busyMsg)}
					onCursorChange={setConfirmCursor}
					onBack={() =>
						setScreen({ name: "wizard", mode: "install" })
					}
					onConfirm={(idx) => {
						if (idx === 0) {
							void runApplyFlow(
								"install",
								screen.source,
								screen.css,
								screen.target,
							);
						} else {
							setScreen({ name: "wizard", mode: "install" });
						}
					}}
				/>
			) : null}

			{busyMsg ? (
				<Box marginTop={1}>
					<Text color="yellow">{busyMsg}</Text>
				</Box>
			) : statusMsg ? (
				<Box marginTop={1}>
					<Text color={statusMsg.type === "error" ? "red" : "green"}>
						{statusMsg.text}
					</Text>
				</Box>
			) : null}
		</Box>
	);
}

/** Launches the interactive Ink TUI for managing Firefox CSS themes. */
export async function startTui(): Promise<void> {
	const instance = render(<TuiApp />);
	await instance.waitUntilExit();
}

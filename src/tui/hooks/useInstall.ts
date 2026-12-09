import { homedir } from "node:os";
import { resolve } from "node:path";

import { useEffect, useRef, useState } from "react";

import {
	classifyThemeInput,
	resolveThemeInput,
} from "../../theme-protocols.js";
import { applyThemePayload, inspectChromeDir } from "../../theme-store.js";
import type {
	ProfileInfo,
	ResolvedThemePayload,
	StyleTarget,
} from "../../types.js";
import {
	errorMessage,
	type Feedback,
	type FocusEntry,
} from "../lib/feedback.js";
import { inspectPayload, validateSourceKind } from "../lib/installSource.js";
import { targetLabels } from "../lib/utils.js";
import type { InstallScreenName, Navigate } from "../types.js";

export function useInstall({
	profile,
	activeTab,
	feedback,
	navigate,
	focusEntry,
	refreshManifest,
	showOverview,
}: {
	profile: ProfileInfo | null;
	activeTab: StyleTarget;
	feedback: Feedback;
	navigate: Navigate;
	focusEntry: FocusEntry;
	refreshManifest: () => void;
	showOverview: () => void;
}) {
	const { setBusy, clearStatus, report, reportError, waitUntilRenderFlush } =
		feedback;
	const [modeCursor, setModeCursor] = useState(1);
	const [sourceError, setSourceError] = useState<string>();
	const [targetCursor, setTargetCursor] = useState(0);
	const [drafts, setDrafts] = useState(["", "", "", ""]);
	const [sourceCursor, setSourceCursor] = useState(0);
	const prepared = useRef<{
		payload: ResolvedThemePayload;
		chooseTargets: boolean;
		sharedEntry?: string;
	} | null>(null);
	useEffect(() => () => prepared.current?.payload.cleanup(), []);
	function navigateToStep(screen: Parameters<Navigate>[0]): void {
		setSourceError(undefined);
		navigate(screen);
	}

	function openWizard(): void {
		setDrafts(["", "", "", ""]);
		setSourceCursor(0);
		navigateToStep({ name: "wizard-input" });
	}
	function discardPrepared(): void {
		prepared.current?.payload.cleanup();
		prepared.current = null;
	}

	function applyTheme(append: boolean): void {
		const installation = prepared.current;
		if (!profile || !installation) return;
		const { payload, chooseTargets, sharedEntry } = installation;
		try {
			if (
				append &&
				inspectChromeDir(profile.path).state === "unmanaged"
			) {
				throw new Error(
					"Unmanaged theme files found. Reopen this profile to manage them first.",
				);
			}
			const { manifest: next, entry } = applyThemePayload(
				profile.path,
				chooseTargets
					? {
							...payload,
							source: {
								...payload.source,
								targetSelection: sharedEntry
									? "shared"
									: "fixed",
							},
							chromeEntry:
								targetCursor === 0
									? (sharedEntry ?? payload.chromeEntry)
									: undefined,
							contentEntry:
								targetCursor === 1
									? (sharedEntry ?? payload.contentEntry)
									: undefined,
						}
					: payload,
				append ? "add" : "install",
			);
			discardPrepared();
			focusEntry(next, entry);
			showOverview();
			const locations = (["chrome", "content"] as const)
				.filter((target) => entry.targets[target])
				.map((target) => targetLabels[target])
				.join(" and ");
			report(
				[
					`Installed "${entry.name}" in ${locations}.`,
					...payload.warnings,
				].join(" "),
			);
		} catch (error) {
			refreshManifest();
			reportError("install the theme", error);
		}
	}

	function showInstallOptions(): void {
		setModeCursor(0);
		navigateToStep({ name: "wizard-install-options" });
	}

	async function submitSource(): Promise<void> {
		const value = drafts[sourceCursor].trim();
		if (!value) {
			setSourceError(
				sourceCursor === 3
					? "Open the editor and enter CSS."
					: "Enter a source.",
			);
			return;
		}
		const source =
			value === "~"
				? homedir()
				: value.startsWith("~/")
					? resolve(homedir(), value.slice(2))
					: value;
		const options =
			sourceCursor === 3
				? { css: value, target: activeTab }
				: { source: source };
		let cancelled = false;
		let payload: ResolvedThemePayload | undefined;
		clearStatus();
		setSourceError(undefined);
		setBusy({
			text: "Checking theme source…",
			cancel: () => {
				cancelled = true;
				setBusy(null);
			},
		});
		try {
			await waitUntilRenderFlush();
			if (cancelled) return;
			const input = classifyThemeInput(options.source, options.css);
			validateSourceKind(sourceCursor, source, input.kind);
			payload = await resolveThemeInput(options);
			if (cancelled) return;
			const { chooseTargets, sharedEntry } = inspectPayload(
				input,
				payload,
			);
			prepared.current = { payload, chooseTargets, sharedEntry };
			payload = undefined;
			if (chooseTargets) {
				setTargetCursor(0);
				navigateToStep({ name: "wizard-target" });
			} else {
				showInstallOptions();
			}
		} catch (error) {
			if (!cancelled) setSourceError(errorMessage(error));
		} finally {
			payload?.cleanup();
			if (!cancelled) setBusy(null);
		}
	}

	function goBack(screen: InstallScreenName): void {
		switch (screen) {
			case "wizard-css":
				navigateToStep({ name: "wizard-input" });
				break;
			case "wizard-input":
				navigateToStep({ name: "list" });
				break;
			case "wizard-target":
				discardPrepared();
				navigateToStep({
					name: sourceCursor === 3 ? "wizard-css" : "wizard-input",
				});
				break;
			case "wizard-install-options":
				if (prepared.current?.chooseTargets)
					navigateToStep({ name: "wizard-target" });
				else {
					discardPrepared();
					navigateToStep({ name: "wizard-input" });
				}
				break;
			case "wizard-confirm-replace":
				showInstallOptions();
				break;
		}
	}

	const installation = prepared.current;
	const target: StyleTarget = installation?.chooseTargets
		? targetCursor === 0
			? "chrome"
			: "content"
		: installation?.payload.chromeEntry
			? "chrome"
			: "content";

	return {
		drafts,
		sourceCursor,
		targetCursor,
		modeCursor,
		target,
		sourceError,
		clearError: () => setSourceError(undefined),
		setDraft: (value: string) =>
			setDrafts((current) =>
				current.map((draft, index) =>
					index === sourceCursor ? value : draft,
				),
			),
		setSourceCursor,
		setTargetCursor,
		setModeCursor,
		openWizard,
		goBack,
		submitSource,
		showInstallOptions,
		applyTheme,
		openCss: () => navigateToStep({ name: "wizard-css" }),
		reviewReplacement: () => {
			setModeCursor(1);
			navigateToStep({ name: "wizard-confirm-replace" });
		},
	};
}

export type InstallWorkflow = ReturnType<typeof useInstall>;

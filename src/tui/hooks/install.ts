import { useEffect, useRef, useState } from "react";

import { createPreviewProfile } from "../../lib/preview.js";
import { themeSources, validateSourceKind } from "../../lib/prompts.js";
import {
	classifyThemeInput,
	getThemeTargetSelection,
	resolveThemeInput,
	selectThemeTarget,
} from "../../lib/sources.js";
import { applyThemePayload } from "../../lib/store.js";
import { styleTargets, targetLabels } from "../../lib/stylesheets.js";
import type {
	ProfileInfo,
	ResolvedThemePayload,
	ThemeRemoval,
} from "../../types.js";
import {
	errorMessage,
	type Feedback,
	type FocusEntry,
} from "../lib/feedback.js";
import { startPreviewDir } from "../lib/preview.js";
import type { InstallScreenName, Navigate } from "../types.js";

export function useInstall({
	profile,
	feedback,
	navigate,
	focusEntry,
	refreshManifest,
	showOverview,
}: {
	profile: ProfileInfo | null;
	feedback: Feedback;
	navigate: Navigate;
	focusEntry: FocusEntry;
	refreshManifest: () => void;
	showOverview: () => void;
}) {
	const { setBusy, clearStatus, report, reportError, waitUntilRenderFlush } =
		feedback;
	const [intent, setIntent] = useState<"install" | "preview">("install");
	const [modeCursor, setModeCursor] = useState(0);
	const [sourceError, setSourceError] = useState<string>();
	const [targetCursor, setTargetCursor] = useState(0);
	const [drafts, setDrafts] = useState(() => themeSources.map(() => ""));
	const [sourceCursor, setSourceCursor] = useState(0);
	const [sourceFieldOpen, setSourceFieldOpen] = useState(false);
	const prepared = useRef<{
		payload: ResolvedThemePayload;
		selection: ReturnType<typeof getThemeTargetSelection>;
	} | null>(null);
	const [variantCursor, setVariantCursor] = useState(0);
	const [variants, setVariants] = useState<string[]>([]);
	const variantChoice = useRef<{
		choose: (value: string) => void;
		cancel: () => void;
	} | null>(null);
	const previewing = useRef(false);
	useEffect(
		() => () => {
			variantChoice.current?.cancel();
			prepared.current?.payload.cleanup();
		},
		[],
	);
	const source = themeSources[sourceCursor];
	const sourceScreen = "wizard-input";
	function navigateToStep(screen: Parameters<Navigate>[0]): void {
		setSourceError(undefined);
		navigate(screen);
	}

	function openWizard(next: "install" | "preview" = "install"): void {
		setIntent(next);
		setDrafts(themeSources.map(() => ""));
		setSourceCursor(0);
		setSourceFieldOpen(false);
		navigateToStep({ name: "wizard-input" });
	}

	function openSourceField(): void {
		setSourceError(undefined);
		setSourceFieldOpen(true);
	}

	function closeSourceField(): void {
		setSourceError(undefined);
		setSourceFieldOpen(false);
	}
	function discardPrepared(): void {
		prepared.current?.payload.cleanup();
		prepared.current = null;
	}

	function applyTheme(removal?: ThemeRemoval): void {
		const installation = prepared.current;
		if (!profile || !installation) return;
		const { payload, selection } = installation;
		try {
			const target =
				selection.options[targetCursor] ?? selection.suggested;
			const {
				manifest: next,
				entry,
				backupPath,
			} = applyThemePayload(
				profile.path,
				selectThemeTarget(payload, target, selection.sharedEntry),
				removal === undefined ? "add" : "install",
				removal,
			);
			discardPrepared();
			focusEntry(next, entry);
			showOverview();
			const locations = styleTargets
				.filter((target) => entry.targets[target])
				.map((target) => targetLabels[target])
				.join(" and ");
			report(
				[
					`Installed "${entry.name}" in ${locations}.`,
					...(backupPath
						? [`Moved existing themes to ${backupPath}.`]
						: []),
					...payload.warnings,
				].join(" "),
			);
		} catch (error) {
			refreshManifest();
			reportError("install the theme", error);
		}
	}

	async function previewPrepared(): Promise<void> {
		const installation = prepared.current;
		if (previewing.current || !installation) return;
		previewing.current = true;
		const { payload, selection } = installation;
		const warnings = [...payload.warnings];
		try {
			const profileDir = createPreviewProfile((dir) => {
				applyThemePayload(
					dir,
					selectThemeTarget(
						payload,
						selection.options[targetCursor] ?? selection.suggested,
						selection.sharedEntry,
					),
					"install",
				);
			});
			discardPrepared();
			showOverview();
			const note = ["Preview closed.", ...warnings]
				.filter(Boolean)
				.join(" ");
			await startPreviewDir(profileDir, feedback, note);
		} catch (error) {
			reportError("preview the theme", error);
		} finally {
			previewing.current = false;
		}
	}

	function showInstallOptions(): void {
		if (intent === "preview") {
			queueMicrotask(() => {
				void previewPrepared();
			});
			return;
		}
		setModeCursor(0);
		navigateToStep({ name: "wizard-install-options" });
	}

	async function submitSource(): Promise<void> {
		const value = drafts[sourceCursor].trim();
		if (!value) {
			setSourceError(
				source.id === "css" ? "Enter CSS." : "Enter a source.",
			);
			return;
		}
		const css = source.id === "css" ? value : undefined;
		const sourceValue = css ? undefined : value;
		let cancelled = false;
		let payload: ResolvedThemePayload | undefined;
		const busy = {
			text: "Checking theme source…",
			cancel: () => {
				cancelled = true;
				setBusy(null);
			},
		};
		clearStatus();
		setSourceError(undefined);
		setBusy(busy);
		try {
			await waitUntilRenderFlush();
			if (cancelled) return;
			const input = classifyThemeInput(sourceValue, css);
			validateSourceKind(source, value, input);
			payload = await resolveThemeInput(
				{
					chooseVariant: (names) => {
						if (cancelled)
							throw new Error("Installation cancelled.");
						return new Promise<string>((resolve, reject) => {
							variantChoice.current = {
								choose: (value) => {
									variantChoice.current = null;
									setBusy(busy);
									navigateToStep({ name: sourceScreen });
									resolve(value);
								},
								cancel: () => {
									variantChoice.current = null;
									cancelled = true;
									reject(
										new Error("Installation cancelled."),
									);
								},
							};
							setVariants(names);
							setVariantCursor(0);
							setBusy(null);
							navigateToStep({ name: "wizard-variant" });
						});
					},
				},
				input,
			);
			if (cancelled) return;
			const selection = getThemeTargetSelection(input, payload);
			prepared.current = { payload, selection };
			payload = undefined;
			if (selection.options.length > 0) {
				const index = selection.options.indexOf(selection.suggested);
				setTargetCursor(index < 0 ? 0 : index);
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
				closeSourceField();
				navigateToStep({ name: "wizard-input" });
				break;
			case "wizard-input":
				if (sourceFieldOpen) closeSourceField();
				else navigateToStep({ name: "list" });
				break;
			case "wizard-variant":
				variantChoice.current?.cancel();
				navigateToStep({ name: sourceScreen });
				break;
			case "wizard-target":
				discardPrepared();
				navigateToStep({ name: sourceScreen });
				break;
			case "wizard-install-options":
				if (prepared.current?.selection.options.length)
					navigateToStep({ name: "wizard-target" });
				else {
					discardPrepared();
					navigateToStep({ name: sourceScreen });
				}
				break;
			case "wizard-confirm-replace":
				showInstallOptions();
				break;
		}
	}

	const selection = prepared.current?.selection;
	const targetOptions = selection?.options ?? [];
	const target = targetOptions[targetCursor] ?? selection?.suggested;

	return {
		intent,
		drafts,
		sourceCursor,
		sourceFieldOpen,
		targetCursor,
		modeCursor,
		target,
		targetOptions,
		variants,
		variantCursor,
		setVariantCursor,
		chooseVariant: (index: number) =>
			variantChoice.current?.choose(variants[index]),
		sourceError,
		clearError: () => setSourceError(undefined),
		setDraft: (value: string) =>
			setDrafts((current) =>
				current.map((draft, index) =>
					index === sourceCursor ? value : draft,
				),
			),
		setSourceCursor,
		openSourceField,
		setTargetCursor,
		setModeCursor,
		openWizard,
		goBack,
		submitSource,
		showInstallOptions,
		applyTheme,
		reviewReplacement: () => {
			setModeCursor(0);
			navigateToStep({ name: "wizard-confirm-replace" });
		},
	};
}

export type InstallWorkflow = ReturnType<typeof useInstall>;

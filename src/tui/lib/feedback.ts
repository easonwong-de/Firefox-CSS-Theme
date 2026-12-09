import type { InstalledThemeEntry, ThemeMetaManifest } from "../../types.js";

export interface BusyState {
	text: string;
	cancel?: () => void;
	cancelLabel?: string;
}

export interface Feedback {
	setBusy: (busy: BusyState | null) => void;
	clearStatus: () => void;
	report: (text: string) => void;
	setError: (text: string) => void;
	reportError: (action: string, error: unknown) => void;
	waitUntilRenderFlush: () => Promise<void>;
}

export type FocusEntry = (
	manifest: ThemeMetaManifest,
	entry: InstalledThemeEntry,
) => void;

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

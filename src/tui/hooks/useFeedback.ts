import { useApp } from "ink";
import { useEffect, useState } from "react";

import type { Notice } from "../components/Workspace.js";
import {
	type BusyState,
	errorMessage,
	type Feedback,
} from "../lib/feedback.js";

export function useFeedback(discoveryError?: string) {
	const { waitUntilRenderFlush } = useApp();
	const [busy, setBusy] = useState<BusyState | null>(null);
	const [status, setStatus] = useState<Notice | null>(
		discoveryError
			? {
					type: "error",
					text: `Could not read Firefox profiles. ${discoveryError}`,
				}
			: null,
	);

	useEffect(() => {
		if (status?.type !== "info") return;
		const timer = setTimeout(() => setStatus(null), 6500);
		return () => clearTimeout(timer);
	}, [status]);

	const feedback: Feedback = {
		waitUntilRenderFlush,
		setBusy,
		clearStatus: () => setStatus(null),
		report: (text) => setStatus({ type: "info", text }),
		setError: (text) => setStatus({ type: "error", text }),
		reportError: (action, error) =>
			setStatus({
				type: "error",
				text: `Could not ${action}. ${errorMessage(error)}`,
			}),
	};
	return { busy, status, feedback };
}

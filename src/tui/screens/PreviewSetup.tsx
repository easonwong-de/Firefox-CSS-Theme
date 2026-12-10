import { useState } from "react";

import { Choice } from "../components/Choice.js";
import { Workspace } from "../components/Workspace.js";
import { back, choose, select } from "../lib/keys.js";
import type { ScreenFrame } from "../types.js";

export function PreviewSetupScreen({
	frame,
	onPreview,
}: {
	frame: ScreenFrame;
	onPreview: (atbc: boolean) => void;
}) {
	const [cursor, setCursor] = useState(0);
	return (
		<Workspace
			{...frame}
			location="Preview with Adaptive Tab Bar Colour?"
			locationGap={0}
			navigation={[back, choose, select]}
		>
			<Choice
				rounds={[{ title: "", items: ["No", "Yes"], cursor }]}
				onCursor={setCursor}
				onChoose={(index) => onPreview(index === 1)}
				active={frame.active}
			/>
		</Workspace>
	);
}

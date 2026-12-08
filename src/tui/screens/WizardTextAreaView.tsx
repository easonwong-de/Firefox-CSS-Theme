import { Box, Text } from "ink";
import type React from "react";

import { CssTextArea } from "../components/CssTextArea.js";
import { KeyHints } from "../components/KeyHints.js";

/** Renders the multi-line CSS editor view. */
export function WizardTextAreaView({
	value,
	onChange,
	onClose,
}: {
	value: string;
	onChange: (next: string) => void;
	onClose: () => void;
}): React.JSX.Element {
	return (
		<Box flexDirection="column">
			<Text bold>Inline CSS</Text>
			<Box marginTop={1}>
				<CssTextArea
					value={value}
					onChange={onChange}
					isActive={true}
					onClose={onClose}
				/>
			</Box>
			<KeyHints
				rows={[
					[
						{ key: "Enter", label: "New line" },
						...(value.length > 0
							? [{ key: "Ctrl+U", label: "Clear" }]
							: []),
						{ key: "Esc", label: "Done" },
					],
				]}
			/>
		</Box>
	);
}

import { Box, Text } from "ink";
import stringWidth from "string-width";

import { terminalText } from "../lib/layout.js";

export function ThemeDetails({
	details,
	rows,
	offset,
	width,
}: {
	details: Array<[string, string]>;
	rows: number;
	offset: number;
	width: number;
}) {
	return details.slice(offset, offset + rows).map(([label, value], index) => {
		const page =
			index === rows - 1 && details.length > rows
				? offset + rows < details.length
					? "[PgDn]"
					: "[PgUp]"
				: "";
		return (
			<Box key={label} paddingLeft={4} gap={1}>
				<Box width={width - 4 - (page ? stringWidth(page) + 1 : 0)}>
					<Text wrap="truncate-end">
						<Text dimColor>{label}: </Text>
						{terminalText(value)}
					</Text>
				</Box>
				{page && (
					<Text dimColor wrap="truncate-end">
						{page}
					</Text>
				)}
			</Box>
		);
	});
}

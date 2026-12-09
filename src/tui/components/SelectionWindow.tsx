import { Box, type DOMElement, useBoxMetrics } from "ink";
import { type ReactNode, useRef } from "react";

export function SelectionWindow({
	cursor,
	paddingX = 0,
	total,
	children,
}: {
	cursor: number;
	paddingX?: number;
	total: number;
	children: ReactNode;
}): React.JSX.Element {
	const ref = useRef<DOMElement>(null);
	const { height } = useBoxMetrics(ref);
	const visible = Math.max(1, height);
	const offset = Math.max(
		0,
		Math.min(cursor - Math.floor(visible / 2), total - visible),
	);

	return (
		<Box
			ref={ref}
			flexGrow={1}
			flexDirection="column"
			flexShrink={1}
			minHeight={1}
			overflowY="hidden"
			contentOffsetY={offset}
			paddingX={paddingX}
		>
			<Box flexDirection="column" flexShrink={0} width="100%">
				{children}
			</Box>
		</Box>
	);
}

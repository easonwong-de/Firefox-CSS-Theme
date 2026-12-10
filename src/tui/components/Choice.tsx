import { useInput } from "ink";

import {
	ChoiceList,
	type QuestionRound,
	QuestionTree,
} from "./QuestionTree.js";

export function Choice({
	rounds,
	onCursor,
	onChoose,
	active,
	compact = false,
}: {
	rounds: QuestionRound[];
	onCursor: (index: number) => void;
	onChoose: (index: number) => void;
	active: boolean;
	compact?: boolean;
}) {
	const current = rounds[rounds.length - 1];
	const count = current?.items.length ?? 0;
	const cursor = current?.cursor ?? 0;
	useInput(
		(input, key) => {
			const last = count - 1;
			if (key.upArrow || key.leftArrow || input === "k")
				onCursor(Math.max(0, cursor - 1));
			else if (key.downArrow || key.rightArrow || input === "j")
				onCursor(Math.min(last, cursor + 1));
			else if (key.home) onCursor(0);
			else if (key.end) onCursor(last);
			else if (key.return) onChoose(cursor);
		},
		{ isActive: active && count > 0 && !current?.settled },
	);
	if (rounds.length < 2) {
		return (
			<ChoiceList
				items={current?.items ?? []}
				cursor={cursor}
				settled={current?.settled}
			/>
		);
	}
	return <QuestionTree rounds={rounds} compact={compact} />;
}

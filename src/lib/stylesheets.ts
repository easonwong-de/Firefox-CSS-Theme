export const styleTargets = ["chrome", "content"] as const;

export const targetLabels = {
	chrome: "userChrome",
	content: "userContent",
} as const;

export const stylesheetNames = {
	chrome: "userChrome.css",
	content: "userContent.css",
} as const;

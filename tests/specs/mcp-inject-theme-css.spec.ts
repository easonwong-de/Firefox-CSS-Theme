import { expect, test } from "bun:test";

import { launchMcpBrowser, withMcpClient } from "../utils.js";

test("MCP injects a content stylesheet over stdio", async () => {
	await withMcpClient(async (client) => {
		await launchMcpBrowser(client);
		const inject = await client.callTool({
			name: "inject_theme_css",
			arguments: { css: "body { color: red }", target: "content" },
		});
		expect(inject.content).toEqual([
			{
				type: "text",
				text: JSON.stringify(
					{ id: "mcp-injected-style", success: true },
					null,
					2,
				),
			},
		]);
	});
});

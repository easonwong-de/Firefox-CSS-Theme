import { expect, test } from "bun:test";

import { launchMcpBrowser, withMcpClient } from "../utils.js";

test("MCP advertises its tools and serves browser commands over stdio", async () => {
	await withMcpClient(async (client) => {
		const { tools } = await client.listTools();
		expect(tools.map(({ name }) => name).sort()).toEqual([
			"close_browser",
			"customize_toolbar",
			"execute_chrome_javascript",
			"get_computed_styles",
			"get_ui_tree",
			"inject_theme_css",
			"launch_browser",
			"list_theme_css",
			"query_ui_elements",
			"remove_theme_css",
			"take_ui_screenshot",
		]);
		const launch = await launchMcpBrowser(client);
		expect(launch.content).toEqual([
			{
				type: "text",
				text: "Firefox launched successfully in the chrome context.",
			},
		]);

		const query = await client.callTool({
			name: "query_ui_elements",
			arguments: { selector: "#nav-bar" },
		});
		expect(query.content).toEqual([
			expect.objectContaining({
				type: "text",
				text: expect.stringContaining('"id": "nav-bar"'),
			}),
		]);
		const invalid = await client.callTool({
			name: "query_ui_elements",
			arguments: { selector: 3 },
		});
		expect(invalid.isError).toBe(true);

		const close = await client.callTool({ name: "close_browser" });
		expect(close.content).toEqual([
			{ type: "text", text: "Firefox closed successfully." },
		]);
		const closed = await client.callTool({
			name: "query_ui_elements",
			arguments: { selector: "#nav-bar" },
		});
		expect(closed.isError).toBe(true);
	});
});

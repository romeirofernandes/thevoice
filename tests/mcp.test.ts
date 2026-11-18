import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createDocsServer } from "../packages/mcp/src/index";
it("serves agent tools, resources and prompts through the MCP protocol", async () => {
  const guide = readFileSync(
    new URL("../docs/agent-guide.md", import.meta.url),
    "utf8",
  );
  const server = createDocsServer(guide);
  const client = new Client({ name: "integration-test", version: "1.0.0" });
  const [left, right] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(left), client.connect(right)]);
  try {
    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual([
      "get_integration_guide",
      "search_docs",
    ]);
    const result = await client.callTool({
      name: "search_docs",
      arguments: { query: "Hono authentication" },
    });
    expect(JSON.stringify(result.content)).toContain("verifyHostSession");
    const full = await client.callTool({
      name: "get_integration_guide",
      arguments: {},
    });
    expect(JSON.stringify(full.content)).toContain("offers hosted projects and a self-hosted integration");
    expect(
      (await client.readResource({ uri: "thevoice://docs/integration" }))
        .contents[0],
    ).toMatchObject({ text: guide });
    const prompt = await client.getPrompt({
      name: "integrate_the_voice",
      arguments: { framework: "Next.js" },
    });
    expect(JSON.stringify(prompt.messages)).toContain("Next.js application");
    expect(
      (await client.callTool({ name: "search_docs", arguments: { query: "" } }))
        .isError,
    ).toBe(true);
  } finally {
    await client.close();
    await server.close();
  }
});

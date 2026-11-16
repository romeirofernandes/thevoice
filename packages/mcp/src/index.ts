import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
export function createDocsServer(guide: string) {
  const sections = guide.split(/\n(?=## )/);
  const server = new McpServer({ name: "the-voice", version: "0.1.0" });
  server.registerResource(
    "integration-guide",
    "thevoice://docs/integration",
    {
      mimeType: "text/markdown",
      description: "The Voice setup, API, privacy and verification guide.",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/markdown", text: guide }],
    }),
  );
  server.registerTool(
    "get_integration_guide",
    {
      description:
        "Get the complete, bundled integration guide for The Voice React voice-control framework.",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async () => ({ content: [{ type: "text", text: guide }] }),
  );
  server.registerTool(
    "search_docs",
    {
      description:
        "Search bundled The Voice docs for setup, React, Hono, routes, actions, voice feedback or privacy.",
      inputSchema: { query: z.string().trim().min(1).max(200) },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ query }) => {
      const terms = query.toLowerCase().split(/\s+/);
      const matches = sections
        .map((text) => ({
          text,
          score: terms.reduce(
            (score, term) =>
              score + (text.toLowerCase().includes(term) ? 1 : 0),
            0,
          ),
        }))
        .filter((match) => match.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);
      return {
        content: [
          {
            type: "text",
            text: matches.length
              ? matches.map((match) => match.text).join("\n\n")
              : "No matching section. Use get_integration_guide for the full reference.",
          },
        ],
      };
    },
  );
  server.registerPrompt(
    "integrate_the_voice",
    {
      description:
        "Plan and implement The Voice in an existing host application.",
      argsSchema: { framework: z.string().max(200).optional() },
    },
    async ({ framework }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Help me integrate The Voice into my ${framework || "React"} application. Inspect my codebase first and implement against real routes and host APIs. Use the following bundled reference.\n\n${guide}`,
          },
        },
      ],
    }),
  );
  return server;
}

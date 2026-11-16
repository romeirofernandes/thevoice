# the voice MCP

read-only integration documentation for coding agents. uses the official MCP TypeScript SDK and stdio. no API keys, network service, project source access, or write permissions are required.

from the repository root:

```sh
npm install
npm run build --workspace @thevoice/mcp
```

add this to an MCP client's configuration, replacing the absolute path with your checkout:

```json
{
  "mcpServers": {
    "the-voice": {
      "command": "node",
      "args": ["/absolute/path/to/thevoice/packages/mcp/dist/stdio.js"]
    }
  }
}
```

restart or reconnect the agent's MCP client. ask it to use `get_integration_guide` or `search_docs`, read `thevoice://docs/integration`, or select the `integrate_the_voice` prompt. client configuration shapes vary, but the command and argument are the same. the server is source-distributed and not published to npm yet.

this MCP supplies knowledge to help an agent integrate the framework. browser actions still run through the host application's voice runtime and permissions.

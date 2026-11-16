#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createDocsServer } from "./index.js";
import guide from "../../../docs/agent-guide.md";
const server = createDocsServer(guide);
await server.connect(new StdioServerTransport());

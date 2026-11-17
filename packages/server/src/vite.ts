import type { IncomingMessage, ServerResponse } from "node:http";
import { existsSync } from "node:fs";
import path from "node:path";
import { getRequestListener } from "@hono/node-server";
import { createProductionVoiceApp } from "./production.js";

/** Local development only. Production must use the host's authenticated backend. */
export function voiceDevServer() {
  return {
    name: "thevoice-local-api",
    apply: "serve" as const,
    configureServer(server: {
      config: { root: string };
      middlewares: { use(path: string, handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void): void };
    }) {
      for (const name of [".env.local", ".env"]) {
        const file = path.join(server.config.root, name);
        if (existsSync(file)) process.loadEnvFile(file);
      }
      const developmentSecret = process.env.VOICE_SESSION_SECRET || crypto.randomUUID() + crypto.randomUUID();
      const servers = new Map<string, ReturnType<typeof getRequestListener>>();
      server.middlewares.use("/api/voice", (req, res) => {
        const origin = req.headers.origin;
        const host = req.headers.host;
        const local = (value: string) => {
          try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname); } catch { return false; }
        };
        if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") || !origin || !host || !local(origin) || new URL(origin).host !== host) {
          res.writeHead(403, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "The local voice API only accepts same-origin localhost requests. Configure host authentication for production." })); return;
        }
        const keys = process.env.GROQ_API_KEYS?.split(/[,\s]+/).filter(Boolean) ?? [];
        if (process.env.GROQ_API_KEY) keys.push(process.env.GROQ_API_KEY);
        if (!keys.length) {
          res.writeHead(503, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Add GROQ_API_KEYS to .env.local using .env.voice.example, then restart Vite." })); return;
        }
        let handler = servers.get(origin);
        if (!handler) {
          const app = createProductionVoiceApp({ apiKeys: keys, sessionSecret: developmentSecret, origin });
          handler = getRequestListener(request => { const url = new URL(request.url); url.pathname = "/api/voice" + url.pathname; return app.fetch(new Request(url, request)); }); servers.set(origin, handler);
        }
        void handler(req, res);
      });
    },
  };
}

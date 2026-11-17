import { serve, getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { existsSync } from "node:fs";
import { createProductionVoiceApp } from "./production.js";
export function voiceAppFromEnv() {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
  return createProductionVoiceApp({
    apiKeys: (process.env.GROQ_API_KEYS ?? process.env.GROQ_API_KEY ?? "").split(/[,\s]+/).filter(Boolean),
    sessionSecret: process.env.VOICE_SESSION_SECRET,
    origin: process.env.VOICE_ORIGIN || undefined,
  });
}
function forwardedRequest(request: Request) {
  const url = new URL(request.url);
  if (request.headers.get("x-forwarded-proto") === "https") url.protocol = "https:";
  return new Request(url, request);
}
export function createNodeVoiceHandler() {
  const api = voiceAppFromEnv();
  return getRequestListener(request => api.fetch(forwardedRequest(request)));
}
export function startVoiceServer({ root = "dist", port = Number(process.env.PORT || 3000) } = {}) {
  const api = voiceAppFromEnv();
  const app = new Hono();
  app.all("/api/voice/*", c => api.fetch(forwardedRequest(c.req.raw)));
  app.all("/api/*", c => c.json({ error: "Unknown API route" }, 404));
  app.use("*", serveStatic({ root }));
  app.get("*", serveStatic({ root, path: "index.html" }));
  return serve({ fetch: app.fetch, port, hostname: process.env.HOST || "0.0.0.0" });
}

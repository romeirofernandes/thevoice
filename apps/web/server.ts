import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import {
  createVoiceApp,
  groqProviders,
  localProviders,
  type Providers,
} from "../../packages/server/src/index";
import { sandboxPlan } from "./sandbox";
import { existsSync, readFileSync } from "node:fs";
import {
  agentGuide,
  llmsIndex,
  renderSeoHtml,
  robots,
  sitemap,
  siteOrigin,
} from "./seo";
import { spawn } from "node:child_process";
if (existsSync(".env")) process.loadEnvFile(".env");
const port = Number(process.env.PORT || 8787);
const production = process.env.NODE_ENV === "production";
const origins = (
  process.env.ALLOWED_ORIGINS ||
  `http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:${port},http://localhost:${port}`
).split(",");
const mode =
  process.env.VOICE_PROVIDER ||
  (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY ? "groq" : "sandbox");
const providers: Providers =
  mode === "groq"
    ? groqProviders({
        apiKey: process.env.GROQ_API_KEY,
        apiKeys: process.env.GROQ_API_KEYS?.split(/[,\s]+/),
        model: process.env.GROQ_MODEL,
        transcriptionModel: process.env.GROQ_TRANSCRIPTION_MODEL,
      })
    : mode === "local"
      ? localProviders({
          whisperUrl:
            process.env.WHISPER_URL || "http://127.0.0.1:8080/inference",
          ollamaUrl: process.env.OLLAMA_URL || "http://127.0.0.1:11434",
          model: process.env.OLLAMA_MODEL || "qwen3:8b",
        })
      : {
          plan: async (request) => sandboxPlan(request),
          transcribe: async () => {
            throw new Error("Configure a transcription provider.");
          },
        };
const app = new Hono();
const canonicalOrigin = siteOrigin(process.env.SITE_URL);
app.get("/robots.txt", (c) =>
  c.text(robots(canonicalOrigin ?? new URL(c.req.url).origin)),
);
app.get("/sitemap.xml", (c) =>
  c.body(sitemap(canonicalOrigin ?? new URL(c.req.url).origin), 200, {
    "Content-Type": "application/xml; charset=utf-8",
  }),
);
app.get("/llms.txt", (c) =>
  c.text(llmsIndex(canonicalOrigin ?? new URL(c.req.url).origin)),
);
app.get("/llms-full.txt", (c) => c.text(agentGuide));
const sessions = new Map<string, number>();
app.get("/api/config", (c) => {
  const origin = c.req.header("origin");
  if (origin && !origins.includes(origin))
    return c.json({ error: "Origin denied" }, 403);
  let token = getCookie(c, "voice-demo");
  if (!token || !sessions.has(token)) {
    token = crypto.randomUUID();
    sessions.set(token, Date.now() + 86400000);
    setCookie(c, "voice-demo", token, {
      httpOnly: true,
      sameSite: "Strict",
      secure: production,
      maxAge: 86400,
      path: "/",
    });
  }
  for (const [key, expiry] of sessions)
    if (expiry < Date.now()) sessions.delete(key);
  c.header("Cache-Control", "no-store");
  return c.json({ provider: mode, transcription: mode !== "sandbox" });
});
app.route(
  "/api/voice",
  createVoiceApp({
    providers,
    allowedOrigins: origins,
    authenticate: async (request) => {
      const token = request.headers
        .get("cookie")
        ?.match(/(?:^|;\s*)voice-demo=([^;]+)/)?.[1];
      return token && (sessions.get(token) ?? 0) > Date.now()
        ? { userId: token, projectId: "website" }
        : null;
    },
  }),
);
app.get("/playground", (c) => c.redirect("/", 302));
app.get("/playground/", (c) => c.redirect("/", 302));
if (production) {
  const template = readFileSync("./apps/web/dist/index.html", "utf8");
  for (const path of ["/", "/docs"])
    app.get(path, (c) =>
      c.html(
        renderSeoHtml(
          template,
          c.req.path,
          canonicalOrigin ?? new URL(c.req.url).origin,
        ),
      ),
    );
  for (const path of ["/docs/"])
    app.get(path, (c) => c.redirect(c.req.path.slice(0, -1), 308));
  app.use("*", serveStatic({ root: "./apps/web/dist" }));
  app.notFound((c) =>
    c.html(
      '<!doctype html><html lang="en"><head><title>the voice</title><meta name="robots" content="noindex" /></head><body><main><h1>Page not found</h1><a href="/">Back to the voice</a></main></body></html>',
      404,
    ),
  );
}
serve({
  fetch: app.fetch,
  port,
  hostname: process.env.HOST || (production ? "0.0.0.0" : "127.0.0.1"),
});
console.log(`The Voice backend: http://127.0.0.1:${port} (${mode})`);
if (!production) {
  const vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--config", "apps/web/vite.config.ts"],
    { stdio: "inherit" },
  );
  process.on("exit", () => vite.kill());
  process.on("SIGINT", () => {
    vite.kill();
    process.exit();
  });
  process.on("SIGTERM", () => {
    vite.kill();
    process.exit();
  });
}

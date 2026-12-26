import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { createVoiceApp, groqProviders, type Identity } from "../../packages/server/src/index";
interface Bindings {
  GROQ_API_KEY?: string;
  GROQ_API_KEYS?: string;
  SESSION_SECRET: string;
  HOST_ORIGIN: string;
}
const encoder = new TextEncoder();
async function signature(value: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))), b => b.toString(16).padStart(2, "0")).join("");
}
async function identity(token: string | undefined, secret: string): Promise<Identity | null> {
  if (!token) return null;
  const [id, expires, hash, extra] = token.split(".");
  if (extra || !id || !expires || !hash || !/^[a-f0-9-]{36}$/.test(id) || Number(expires) < Date.now() || !Number.isFinite(Number(expires))) return null;
  const expected = await signature(`${id}.${expires}`, secret);
  if (hash.length !== expected.length) return null;
  let difference = 0;
  for (let i = 0; i < hash.length; i++) difference |= hash.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0 ? { userId: id, projectId: "website" } : null;
}
export function workerApp() {
  const app = new Hono<{ Bindings: Bindings }>();
  const servers = new WeakMap<object, ReturnType<typeof createVoiceApp>>();
  app.get("/health", c => c.json({ ok: true }));
  app.use("/api/*", async (c, next) => {
    if (!(c.env.GROQ_API_KEY || c.env.GROQ_API_KEYS?.trim()) || !c.env.SESSION_SECRET || c.env.SESSION_SECRET.length < 32 || !c.env.HOST_ORIGIN) return c.json({ error: "Voice backend is not configured." }, 503);
    const origin = c.req.header("origin");
    if (origin && origin !== c.env.HOST_ORIGIN) return c.json({ error: "Origin denied." }, 403);
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.get("/api/config", async c => {
    let token = getCookie(c, "voice-demo");
    if (!await identity(token, c.env.SESSION_SECRET)) {
      const payload = `${crypto.randomUUID()}.${Date.now() + 86400000}`;
      token = `${payload}.${await signature(payload, c.env.SESSION_SECRET)}`;
      setCookie(c, "voice-demo", token, { httpOnly: true, secure: true, sameSite: "Strict", path: "/", maxAge: 86400 });
    }
    return c.json({ provider: "groq", transcription: true });
  });
  app.all("/api/voice/*", c => {
    let voice = servers.get(c.env);
    if (!voice) {
      voice = createVoiceApp({
        providers: groqProviders({ apiKey: c.env.GROQ_API_KEY, apiKeys: c.env.GROQ_API_KEYS?.split(/[,\s]+/) }),
        allowedOrigins: [c.env.HOST_ORIGIN],
        authenticate: request => identity(request.headers.get("cookie")?.match(/(?:^|;\s*)voice-demo=([^;]+)/)?.[1], c.env.SESSION_SECRET),
      });
      servers.set(c.env, voice);
    }
    const url = new URL(c.req.url); url.pathname = url.pathname.replace(/^\/api\/voice/, "");
    return voice.fetch(new Request(url, c.req.raw));
  });
  return app;
}
export default workerApp();

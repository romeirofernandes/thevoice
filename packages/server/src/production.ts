import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { createVoiceApp, groqProviders, type Identity, type Providers, type ServerOptions } from "./index.js";
export interface ProductionVoiceOptions {
  apiKeys?: string[];
  sessionSecret?: string;
  origin?: string;
  providers?: Providers;
  authenticate?: ServerOptions["authenticate"];
  retrieveContext?: ServerOptions["retrieveContext"];
}
const cookieName = "thevoice-session";
const encoder = new TextEncoder();
async function mac(payload: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)))].map(x => x.toString(16).padStart(2, "0")).join("");
}
/** Signed voice sessions do not grant host-app permissions. Optional host auth remains authoritative. */
export function createProductionVoiceApp(options: ProductionVoiceOptions) {
  const app = new Hono();
  const backends = new Map<string, ReturnType<typeof createVoiceApp>>();
  async function verify(request: Request, origin: string): Promise<Identity | null> {
    const token = request.headers.get("cookie")?.match(/(?:^|;\s*)thevoice-session=([^;]+)/)?.[1];
    const parts = token?.split(".") ?? [];
    if (parts.length !== 3 || !/^[a-f0-9-]{36}$/.test(parts[0]) || !/^\d{13}$/.test(parts[1]) || Number(parts[1]) <= Date.now() || Number(parts[1]) > Date.now() + 86400000 || !/^[a-f0-9]{64}$/.test(parts[2])) return null;
    const expected = await mac(`${parts[0]}.${parts[1]}.${origin}`, options.sessionSecret!);
    let difference = 0; for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ parts[2].charCodeAt(i);
    if (difference) return null;
    return options.authenticate ? options.authenticate(request) : { userId: parts[0], projectId: `voice:${origin}` };
  }
  // Bound total work in one runtime as well as requests per signed session.
  let windowStart = Date.now(), requests = 0;
  app.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    const url = new URL(c.req.url);
    const protocol = c.req.header("x-forwarded-proto") === "https" ? "https:" : url.protocol;
    const host = c.req.header("host") ?? url.host;
    let origin: string;
    try { origin = options.origin ? new URL(options.origin).origin : new URL(`${protocol}//${host}`).origin; }
    catch { return c.json({ error: "Invalid request host." }, 403); }
    if (!options.sessionSecret || options.sessionSecret.length < 32) return c.json({ error: "VOICE_SESSION_SECRET is missing. Run the installer or set it in your deployment environment." }, 503);
    if (!options.providers && !options.apiKeys?.some(Boolean)) return c.json({ error: "Add GROQ_API_KEYS to the server environment, then restart or redeploy." }, 503);
    if (c.req.header("origin") !== origin) return c.json({ error: "Origin is not allowed." }, 403);
    if (Date.now() - windowStart >= 60000) { windowStart = Date.now(); requests = 0; }
    if (++requests > 600) return c.json({ error: "Voice service is busy. Try again shortly." }, 429);
    c.set("voiceOrigin" as never, origin as never);
    await next();
  });
  app.post("/api/voice/session", async c => {
    const origin = c.get("voiceOrigin" as never) as string;
    if (options.authenticate && !await options.authenticate(c.req.raw)) return c.json({ error: "Sign in before using voice." }, 401);
    if (!await verify(c.req.raw, origin)) {
      const payload = `${crypto.randomUUID()}.${Date.now() + 86400000}`;
      const token = `${payload}.${await mac(`${payload}.${origin}`, options.sessionSecret!)}`;
      setCookie(c, cookieName, token, { httpOnly: true, secure: origin.startsWith("https:"), sameSite: "Strict", path: "/api/voice", maxAge: 86400 });
    }
    return c.json({ ready: true });
  });
  app.all("/api/voice/*", c => {
    const origin = c.get("voiceOrigin" as never) as string;
    let backend = backends.get(origin);
    if (!backend) {
      if (backends.size >= 20) return c.json({ error: "Unexpected host. Set VOICE_ORIGIN explicitly." }, 403);
      backend = createVoiceApp({ providers: options.providers ?? groqProviders({ apiKeys: options.apiKeys }), allowedOrigins: [origin], authenticate: request => verify(request, origin), retrieveContext: options.retrieveContext });
      backends.set(origin, backend);
    }
    const url = new URL(c.req.url); url.pathname = url.pathname.replace(/^\/api\/voice/, "");
    return backend.fetch(new Request(url, c.req.raw));
  });
  return app;
}

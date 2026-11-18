import { Hono } from "hono";
import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { bodyLimit } from "hono/body-limit";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { z } from "@thevoice/core";
import { createVoiceApp, groqProviders, type Providers } from "../../packages/server/src/index";

interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface PlatformEnv {
  DB?: { prepare(sql: string): Statement };
  HOST_ORIGIN: string;
  PUBLIC_VOICE_ORIGIN?: string;
  SESSION_SECRET: string;
  GROQ_API_KEY?: string;
  GROQ_API_KEYS?: string;
}
type Project = { id: string; name: string; origins: string; private: number; key_hash: string };
const encoder = new TextEncoder();
const hex = (data: ArrayBuffer) => [...new Uint8Array(data)].map(byte => byte.toString(16).padStart(2, "0")).join("");
const hash = async (value: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
async function signingKey(secret: string) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function issue(subject: string, scope: string, secret: string, seconds: number) {
  const payload = subject + "." + (Math.floor(Date.now() / 1000) + seconds);
  return payload + "." + hex(await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(scope + ":" + payload)));
}
async function verify(token: string | undefined, scope: string, secret: string) {
  const [subject, expiry, digest, extra] = token?.split(".") ?? [];
  if (extra || !/^[a-z0-9_-]{1,128}$/.test(subject ?? "") || !/^\d{10}$/.test(expiry ?? "") || Number(expiry) <= Date.now() / 1000 || !/^[a-f0-9]{64}$/.test(digest ?? "")) return null;
  const signature = Uint8Array.from(digest.match(/../g)!, byte => parseInt(byte, 16));
  return await crypto.subtle.verify("HMAC", await signingKey(secret), signature, encoder.encode(scope + ":" + subject + "." + expiry)) ? subject : null;
}
const originSchema = z.string().max(250).refine(value => {
  try {
    const url = new URL(value);
    return url.origin === value && (url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname)));
  } catch { return false; }
});
const projectSchema = z.object({ name: z.string().trim().min(1).max(80), origins: z.array(originSchema).min(1).max(8), private: z.boolean() });
const month = () => new Date().toISOString().slice(0, 7);
export function platformApp(providers?: Providers) {
  const app = new Hono<{ Bindings: PlatformEnv; Variables: { owner: string } }>();
  app.use("*", async (c, next) => {
    if (!c.req.path.startsWith("/api/platform/") && !c.req.path.startsWith("/hosted/")) return next();
    c.header("Cache-Control", "no-store");
    if (!c.env.DB || (c.env.SESSION_SECRET?.length ?? 0) < 32) return c.json({ error: "Project hosting is not configured." }, 503);
    await next();
  });
  app.use("/api/platform/*", bodyLimit({ maxSize: 16000 }));
  app.post("/api/platform/auth", async c => {
    const origin = c.env.HOST_ORIGIN;
    if (c.req.header("origin") !== origin) return c.json({ error: "Origin denied." }, 403);
    const rpID = new URL(origin).hostname;
    const input = z.object({
      flow: z.enum(["register", "login"]),
      response: z.object({ id: z.string().min(1).max(1000) }).passthrough().optional(),
    }).safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid sign-in request." }, 400);
    const { flow, response } = input.data;
    const db = c.env.DB!;
    const now = Date.now();
    const cookie = { path: "/api/platform", httpOnly: true, secure: origin.startsWith("https:"), sameSite: "Strict" as const };
    if (!response) {
      const id = crypto.randomUUID();
      const owner = crypto.randomUUID();
      const options = flow === "register"
        ? await generateRegistrationOptions({
          rpName: "The Voice", rpID, userName: "The Voice account " + owner.slice(0, 8),
          userID: encoder.encode(owner), attestationType: "none",
          authenticatorSelection: { residentKey: "required", userVerification: "required" },
          supportedAlgorithmIDs: [-7, -257],
        })
        : await generateAuthenticationOptions({ rpID, userVerification: "required" });
      await db.prepare("DELETE FROM auth_challenges WHERE expires < ?").bind(now).run();
      const previous = getCookie(c, "voice-challenge");
      if (previous) await db.prepare("DELETE FROM auth_challenges WHERE id=?").bind(previous).run();
      const saved = await db.prepare("INSERT INTO auth_challenges(id,flow,owner,challenge,expires) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM auth_challenges) < 1000 RETURNING id")
        .bind(id, flow, owner, options.challenge, now + 300000).first();
      if (!saved) return c.json({ error: "Sign-in is busy. Try again shortly." }, 429);
      setCookie(c, "voice-challenge", id, { ...cookie, maxAge: 300 });
      return c.json(options);
    }
    const id = getCookie(c, "voice-challenge");
    deleteCookie(c, "voice-challenge", cookie);
    if (!id) return c.json({ error: "Start sign-in again." }, 400);
    const challenge = await db.prepare("DELETE FROM auth_challenges WHERE id=? AND flow=? AND expires>=? RETURNING owner,challenge")
      .bind(id, flow, now).first<{ owner: string; challenge: string }>();
    if (!challenge) return c.json({ error: "Sign-in expired. Try again." }, 400);
    const verification = { expectedOrigin: origin, expectedRPID: rpID, expectedChallenge: challenge.challenge, requireUserVerification: true };
    try {
      let owner = challenge.owner;
      if (flow === "register") {
        const result = await verifyRegistrationResponse({ ...verification, response: response as unknown as RegistrationResponseJSON });
        if (!result.verified || !result.registrationInfo) throw new Error("Passkey verification failed.");
        const { credential } = result.registrationInfo;
        await db.prepare("INSERT INTO passkeys(credential_id,owner,public_key,counter) VALUES(?,?,?,?)")
          .bind(credential.id, owner, isoBase64URL.fromBuffer(credential.publicKey), credential.counter).run();
      } else {
        const stored = await db.prepare("SELECT owner,public_key,counter FROM passkeys WHERE credential_id=?")
          .bind(response.id).first<{ owner: string; public_key: string; counter: number }>();
        if (!stored) throw new Error("Passkey verification failed.");
        const result = await verifyAuthenticationResponse({
          ...verification, response: response as unknown as AuthenticationResponseJSON,
          credential: { id: response.id, publicKey: isoBase64URL.toBuffer(stored.public_key), counter: stored.counter },
        });
        if (!result.verified) throw new Error("Passkey verification failed.");
        const updated = await db.prepare("UPDATE passkeys SET counter=? WHERE credential_id=? AND counter=? RETURNING owner")
          .bind(result.authenticationInfo.newCounter, response.id, stored.counter).first<{ owner: string }>();
        if (!updated) throw new Error("Passkey verification failed.");
        owner = updated.owner;
      }
      setCookie(c, "voice-owner", await issue(owner, "owner", c.env.SESSION_SECRET, 86400), { ...cookie, maxAge: 86400 });
      return c.json({ ok: true });
    } catch {
      return c.json({ error: "Passkey verification failed. Try again with your saved passkey." }, 400);
    }
  });
  app.use("/api/platform/*", async (c, next) => {
    if (c.req.method !== "GET" && c.req.header("origin") !== c.env.HOST_ORIGIN) return c.json({ error: "Origin denied." }, 403);
    const owner = await verify(getCookie(c, "voice-owner"), "owner", c.env.SESSION_SECRET);
    if (!owner) return c.json({ error: "Sign in to manage projects." }, 401);
    c.set("owner", owner);
    await next();
  });
  app.post("/api/platform/logout", c => {
    deleteCookie(c, "voice-owner", { path: "/api/platform" });
    return c.json({ ok: true });
  });
  app.get("/api/platform/projects", async c => {
    const { results } = await c.env.DB!.prepare("SELECT p.id,p.name,p.origins,p.private,p.release,p.last_seen,COALESCE(u.requests,0) requests,COALESCE(u.errors,0) errors FROM projects p LEFT JOIN usage u ON u.project=p.id AND u.month=? WHERE p.owner=? ORDER BY p.name")
      .bind(month(), c.get("owner")).all<Project>();
    return c.json({ endpoint: c.env.PUBLIC_VOICE_ORIGIN ?? new URL(c.req.url).origin, projects: results.map(row => ({ ...row, origins: JSON.parse(row.origins) })) });
  });
  app.post("/api/platform/projects", async c => {
    const input = projectSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Enter a name and valid app origins." }, 400);
    const id = crypto.randomUUID();
    const key = crypto.randomUUID() + crypto.randomUUID();
    const { name, origins, private: restricted } = input.data;
    const added = await c.env.DB!.prepare("INSERT INTO projects (id,owner,name,origins,private,key_hash) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM projects WHERE owner=?) < 10 RETURNING id")
      .bind(id, c.get("owner"), name, JSON.stringify(origins), +restricted, await hash(key), c.get("owner")).first();
    return added ? c.json({ id, key }, 201) : c.json({ error: "Project limit reached." }, 409);
  });
  app.patch("/api/platform/projects/:id", async c => {
    const input = projectSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Enter a name and valid app origins." }, 400);
    const updated = await c.env.DB!.prepare("UPDATE projects SET name=?,origins=?,private=? WHERE id=? AND owner=? RETURNING id")
      .bind(input.data.name, JSON.stringify(input.data.origins), +input.data.private, c.req.param("id"), c.get("owner")).first();
    return updated ? c.json({ ok: true }) : c.json({ error: "Project not found." }, 404);
  });
  app.post("/api/platform/projects/:id/rotate", async c => {
    const key = crypto.randomUUID() + crypto.randomUUID();
    const updated = await c.env.DB!.prepare("UPDATE projects SET key_hash=? WHERE id=? AND owner=? RETURNING id")
      .bind(await hash(key), c.req.param("id"), c.get("owner")).first();
    return updated ? c.json({ key }) : c.json({ error: "Project not found." }, 404);
  });
  app.use("/hosted/:id/token", bodyLimit({ maxSize: 4000 }));
  app.all("/hosted/:id/:operation", async c => {
    const { id, operation } = c.req.param();
    const project = await c.env.DB!.prepare("SELECT * FROM projects WHERE id=?").bind(id).first<Project>();
    if (!project) return c.json({ error: "Project not found." }, 404);
    const origins: string[] = JSON.parse(project.origins);
    const scope = "app:" + id + ":" + project.key_hash;
    const bearer = c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (operation === "token" && c.req.method === "POST") {
      if (!bearer || await hash(bearer) !== project.key_hash) return c.json({ error: "Invalid project key." }, 401);
      const input = z.object({ userId: z.string().trim().min(1).max(200) }).safeParse(await c.req.json().catch(() => null));
      if (!input.success) return c.json({ error: "A user ID is required." }, 400);
      return c.json({ token: await issue(await hash(input.data.userId), scope, c.env.SESSION_SECRET, 300) });
    }
    if (!["plan", "transcribe"].includes(operation)) return c.json({ error: "Unknown operation." }, 404);
    const origin = c.req.header("origin");
    if (!origin || !origins.includes(origin)) return c.json({ error: "Origin denied." }, 403);
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
    if (c.req.method === "OPTIONS") {
      c.header("Access-Control-Allow-Methods", "POST, OPTIONS");
      c.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Voice-Release");
      return c.body(null, 204);
    }
    if (c.req.method !== "POST") return c.json({ error: "Method not allowed." }, 405);
    const userId = project.private ? await verify(bearer, scope, c.env.SESSION_SECRET) : "public";
    if (!userId) return c.json({ error: "Sign in to the app before using voice." }, 401);
    if (!providers && !c.env.GROQ_API_KEY && !c.env.GROQ_API_KEYS) return c.json({ error: "Voice processing is not configured." }, 503);
    const bucket = month();
    const quota = "INSERT INTO usage(project,month,requests) SELECT ?,?,1 WHERE (SELECT COALESCE(SUM(requests),0) FROM usage WHERE month=?) < 5000 ON CONFLICT(project,month) DO UPDATE SET requests=requests+1 WHERE requests < 500 RETURNING requests";
    if (!await c.env.DB!.prepare(quota).bind(id, bucket, bucket).first()) return c.json({ error: "The monthly voice quota has been reached." }, 429);
    const release = c.req.header("x-voice-release");
    if (release && /^[a-f0-9]{16}$/.test(release)) await c.env.DB!.prepare("UPDATE projects SET release=?,last_seen=? WHERE id=?").bind(release, new Date().toISOString(), id).run();
    const voice = createVoiceApp({
      allowedOrigins: origins,
      providers: providers ?? groqProviders({ incremental: true, apiKey: c.env.GROQ_API_KEY, apiKeys: c.env.GROQ_API_KEYS?.split(/[,\s]+/) }),
      authenticate: async () => ({ userId, projectId: id }),
    });
    const url = new URL(c.req.url);
    url.pathname = "/" + operation;
    const response = await voice.fetch(new Request(url, c.req.raw));
    if (!response.ok) await c.env.DB!.prepare("UPDATE usage SET errors=errors+1 WHERE project=? AND month=?").bind(id, bucket).run();
    return response;
  });
  return app;
}

import { groq, BusyError, type Provider, type Usage } from "./provider.js";
import { guard, stepRequest } from "./prompt.js";
import { memoryStore, redisStore, type LimitStore } from "./limits.js";
import { activityBody, consoleActivity, redisActivity, type ActivityLog } from "./activity.js";
export { groq, BusyError, type Provider, type GroqOptions, type Usage } from "./provider.js";
export { memoryStore, d1Store, redisStore, type LimitStore } from "./limits.js";
export { consoleActivity, d1Activity, redisActivity, type ActivityLog, type ActivityRecord } from "./activity.js";
export { systemPrompt } from "./prompt.js";

export interface Limits {
  /** Model calls one visitor can make. One task takes about three to eight. */
  perMinute?: number;
  perDay?: number;
  /** Model calls for the whole site in a day. This is your spending cap. */
  sitePerDay?: number;
  speechPerDay?: number;
}
export interface VoiceHandlerOptions {
  provider: Provider;
  /** At least 32 random characters. Signs visitor sessions. */
  secret: string;
  /** Your site's address, if the server sees a different host than visitors do. */
  origin?: string;
  store?: LimitStore;
  limits?: Limits;
  /** Gets a record of each request: what was asked, what was pressed and how it ended. */
  onActivity?: ActivityLog;
  /** Return a user id to require sign-in, or null to refuse. */
  authenticate?: (request: Request) => Promise<string | null> | string | null;
  /** The visitor's address from a header your host sets itself. Never trust one visitors can send. */
  clientIp?: (request: Request) => string | null | undefined;
}
const encoder = new TextEncoder();
const day = 86_400;
const cookie = "usethevoice";
async function mac(payload: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)))]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}
/** One home or phone gets billions of IPv6 addresses, so those count by their network. */
export function network(ip: string) {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);
  const [left, right] = ip.split("::").map(side => side.split(":").filter(Boolean));
  // "::" stands for as many zeros as it takes to get to eight parts.
  const parts = right
    ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    : left;
  return parts.slice(0, 4).join(":");
}
/** Reads a body and stops as soon as it's too big. The length header can be missing or wrong. */
async function readBody(request: Request, max: number, message: string) {
  if (Number(request.headers.get("content-length") ?? 0) > max) throw new Refusal(413, message);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw new Refusal(413, message);
    }
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Blob(parts);
}
const longestRecording = 2_000_000,
  recordsPerDay = 200;
class Refusal extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

/** Handles POST /api/voice/session, /step, /transcribe and /activity. Takes a Request, returns a Response, runs anywhere. */
export function createVoiceHandler(options: VoiceHandlerOptions) {
  const store = options.store ?? memoryStore();
  const limits = { perMinute: 24, perDay: 200, sitePerDay: 2000, speechPerDay: 60, ...options.limits };
  if (options.secret.length < 32) throw new Error("VOICE_SESSION_SECRET needs at least 32 characters.");

  const host = (request: Request) =>
    options.origin ? new URL(options.origin).host : (request.headers.get("host") ?? new URL(request.url).host);
  const session = async (request: Request) => {
    const [id, until, signature] = (
      request.headers.get("cookie")?.match(/(?:^|;\s*)usethevoice=([^;]+)/)?.[1] ?? ""
    ).split(".");
    if (!id || !signature || !(Number(until) > Date.now())) return undefined;
    const expected = await mac(`${id}.${until}.${host(request)}`, options.secret);
    if (expected.length !== signature.length) return undefined;
    let difference = 0;
    for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
    return difference ? undefined : id;
  };
  const limit = async (key: string, seconds: number, max: number, message: string) => {
    if ((await store.hit(`${key}:${Math.floor(Date.now() / 1000 / seconds)}`, seconds)) > max)
      throw new Refusal(429, message, seconds === 60 ? 60_000 : undefined);
  };
  const address = async (request: Request) => {
    const ip = options.clientIp?.(request);
    return ip ? (await mac(network(ip), options.secret)).slice(0, 24) : undefined;
  };
  /** Clearing cookies gives a new session, so the address counts too when the host provides one. */
  const who = async (request: Request, visitor: string) => {
    const from = await address(request);
    return [`s:${visitor}`, ...(from ? [`i:${from}`] : [])];
  };
  const spend = async (request: Request, visitor: string, speech = false) => {
    for (const id of await who(request, visitor)) {
      await limit(`${id}:m`, 60, limits.perMinute, "That's a lot at once. Wait a minute and try again.");
      await limit(
        `${id}:${speech ? "a" : "d"}`,
        day,
        speech ? limits.speechPerDay : limits.perDay,
        speech
          ? "You've used today's voice limit. Typing still works."
          : "You've reached today's limit. Come back tomorrow.",
      );
    }
    // One cap for both kinds, because both cost money.
    await limit("site:d", day, limits.sitePerDay, "This site has used its AI limit for today. Come back tomorrow.");
  };
  const json = async (request: Request, max: number): Promise<unknown> => {
    const body = await readBody(request, max, "That's too long.");
    try {
      return JSON.parse(await body.text());
    } catch {
      throw new Refusal(400, "That request isn't valid.");
    }
  };
  return async (request: Request): Promise<Response> => {
    const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
      });
    try {
      if (request.method !== "POST") throw new Refusal(405, "Use POST.");
      let from = "";
      try {
        from = new URL(request.headers.get("origin") ?? "").host;
      } catch {
        /* Handled below. */
      }
      if (from !== host(request) || request.headers.get("sec-fetch-site") === "cross-site")
        throw new Refusal(403, "This only works from its own site.");
      const user = options.authenticate ? await options.authenticate(request) : undefined;
      if (user === null) throw new Refusal(401, "Sign in to use this.");
      const path = new URL(request.url).pathname.replace(/\/$/, "").split("/").at(-1);
      const known = await session(request);
      if (path === "session") {
        if (known) return reply({ ready: true });
        const from = await address(request);
        if (from) await limit(`n:${from}`, 3600, 60, "Too many new visits from your network.");
        const payload = `${crypto.randomUUID()}.${Date.now() + day * 1000}`;
        const secure = request.headers.get("origin")!.startsWith("https:") ? "; Secure" : "";
        return reply({ ready: true }, 200, {
          "Set-Cookie": `${cookie}=${payload}.${await mac(`${payload}.${host(request)}`, options.secret)}; Path=/; Max-Age=${day}; HttpOnly; SameSite=Strict${secure}`,
        });
      }
      if (!known) throw new Refusal(401, "Your session ended.");
      const visitor = user ?? known;
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)].filter(Boolean));
      if (path === "step") {
        const parsed = stepRequest.safeParse(await json(request, 80_000));
        if (!parsed.success) throw new Refusal(400, "That request isn't valid.");
        await spend(request, visitor);
        return reply(guard(await options.provider.decide(parsed.data, signal), parsed.data));
      }
      if (path === "activity") {
        if (!options.onActivity) return new Response(null, { status: 204 });
        const parsed = activityBody.safeParse(await json(request, 40_000));
        if (!parsed.success) throw new Refusal(400, "That request isn't valid.");
        // Its own count, so keeping a record never uses up anyone's AI calls.
        for (const id of await who(request, visitor)) {
          await limit(`l:${id}:m`, 60, limits.perMinute, "Too many records.");
          await limit(`l:${id}:d`, day, recordsPerDay, "Too many records.");
        }
        await limit("site:l", day, limits.sitePerDay, "Too many records.");
        try {
          await options.onActivity({ at: new Date().toISOString(), visitor, ...parsed.data });
        } catch (error) {
          console.error("usethevoice: the activity log failed.", error instanceof Error ? error.message : error);
        }
        return new Response(null, { status: 204 });
      }
      if (path === "transcribe") {
        if (!options.provider.transcribe) throw new Refusal(501, "Voice isn't set up here. Type instead.");
        const body = await readBody(request, longestRecording + 10_000, "That recording is too long.");
        const form = await new Response(body, {
          headers: { "Content-Type": request.headers.get("content-type") ?? "" },
        })
          .formData()
          .catch(() => undefined);
        const audio = form?.get("audio");
        if (!(audio instanceof File) || !audio.type.startsWith("audio/"))
          throw new Refusal(400, "That recording can't be used.");
        await spend(request, visitor, true);
        return reply({ text: (await options.provider.transcribe(audio, signal)).slice(0, 1000) });
      }
      throw new Refusal(404, "Not found.");
    } catch (error) {
      if (error instanceof Refusal) return reply({ error: error.message, retryAfter: error.retryAfter }, error.status);
      if (error instanceof BusyError)
        return reply(
          {
            error:
              error.retryAfter > 90_000
                ? "The AI has reached its limit for now. Try again later."
                : "The AI is busy. Try again in a moment.",
            retryAfter: error.retryAfter,
          },
          429,
        );
      console.error("usethevoice:", error instanceof Error ? error.message : error);
      return reply({ error: "The AI didn't answer. Try again." }, 502);
    }
  };
}

type Env = Record<string, string | undefined>;
/** Everything from environment variables. The generated API route uses this. */
export function voiceFromEnv(
  env: Env = process.env,
  overrides: Partial<VoiceHandlerOptions> & { onUsage?: (usage: Usage) => void } = {},
) {
  let handler: ReturnType<typeof createVoiceHandler> | undefined;
  return async (request: Request): Promise<Response> => {
    const apiKeys = (env.GROQ_API_KEYS ?? env.GROQ_API_KEY ?? "").split(/[,\s]+/).filter(Boolean);
    const missing =
      !apiKeys.length && !overrides.provider
        ? "GROQ_API_KEY"
        : !env.VOICE_SESSION_SECRET && !overrides.secret
          ? "VOICE_SESSION_SECRET"
          : "";
    if (missing)
      return new Response(JSON.stringify({ error: `${missing} isn't set on the server.` }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    const redis =
      env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
        ? ([env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN] as const)
        : undefined;
    handler ??= createVoiceHandler({
      provider: groq({
        apiKeys,
        model: env.VOICE_MODEL,
        speechModel: env.VOICE_SPEECH_MODEL,
        baseUrl: env.VOICE_BASE_URL,
        onUsage:
          overrides.onUsage ??
          (env.VOICE_DEBUG ? usage => console.log("usethevoice", JSON.stringify(usage)) : undefined),
      }),
      secret: env.VOICE_SESSION_SECRET!,
      origin: env.VOICE_ORIGIN || undefined,
      store: redis && redisStore(...redis),
      // These hosts set the header themselves and drop any copy a visitor sends.
      clientIp: env.VERCEL
        ? request => request.headers.get("x-real-ip")
        : env.FLY_APP_NAME
          ? request => request.headers.get("fly-client-ip")
          : undefined,
      limits: env.VOICE_DAILY_LIMIT ? { sitePerDay: Number(env.VOICE_DAILY_LIMIT) } : undefined,
      ...overrides,
      onActivity:
        env.VOICE_ACTIVITY === "off"
          ? undefined
          : (overrides.onActivity ?? (redis ? redisActivity(...redis) : consoleActivity())),
    });
    return handler(request);
  };
}

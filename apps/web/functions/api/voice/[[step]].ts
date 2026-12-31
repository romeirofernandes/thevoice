import { d1Store, voiceFromEnv } from "usethevoice/server";

interface Env {
  GROQ_API_KEYS: string;
  VOICE_SESSION_SECRET: string;
  DB: Parameters<typeof d1Store>[0];
  [name: string]: unknown;
}
let handler: ((request: Request) => Promise<Response>) | undefined;
export const onRequestPost = ({ request, env }: { request: Request; env: Env }) => {
  handler ??= voiceFromEnv(env as unknown as Record<string, string>, {
    store: d1Store(env.DB),
    clientIp: request => request.headers.get("cf-connecting-ip"),
    // A public demo on a free key. Small numbers keep it alive for the next person.
    limits: { perMinute: 14, perDay: 45, sitePerDay: 320, speechPerDay: 20 },
  });
  return handler(request);
};

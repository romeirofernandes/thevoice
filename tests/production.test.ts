import { expect, it, vi } from "vitest";
import { createProductionVoiceApp } from "../packages/server/src/production";
const providers = { plan: vi.fn(async () => ({ message: "Moving down.", steps: [{ id: "1", operation: "scroll" as const, target: "page:current", args: { direction: "down" }, dependsOn: [] }] })), transcribe: vi.fn(async () => "scroll down") };
const secret = "a".repeat(64);
const origin = "https://app.example";
it("runs production planning and transcription only after same-origin signed session setup", async () => {
  const api = createProductionVoiceApp({ providers, sessionSecret: secret });
  const session = await api.request(origin + "/api/voice/session", { method: "POST", headers: { origin } });
  expect(session.status).toBe(200);
  expect(session.headers.get("set-cookie")).toContain("HttpOnly");
  expect(session.headers.get("set-cookie")).toContain("Secure");
  const cookie = session.headers.get("set-cookie")!.split(";")[0];
  const body = JSON.stringify({ text: "scroll down", snapshot: { route: "/", revision: "1", capabilities: [{ id: "page:current", name: "Current page", kind: "page" }] }, history: [] });
  const plan = await api.request(origin + "/api/voice/plan", { method: "POST", headers: { origin, cookie, "content-type": "application/json" }, body });
  expect(plan.status).toBe(200); expect((await plan.json()).steps[0].operation).toBe("scroll");
  const form = new FormData(); form.append("audio", new Blob(["fixture"], { type: "audio/webm" }), "voice.webm");
  const audio = await api.request(origin + "/api/voice/transcribe", { method: "POST", headers: { origin, cookie }, body: form });
  expect(audio.status).toBe(200); expect((await audio.json()).text).toBe("scroll down");
  expect((await api.request(origin + "/api/voice/plan", { method: "POST", headers: { origin, cookie: cookie + "bad", "content-type": "application/json" }, body })).status).toBe(401);
  expect((await api.request(origin + "/api/voice/session", { method: "POST", headers: { origin: "https://foreign.example" } })).status).toBe(403);
  const independent = createProductionVoiceApp({ providers, sessionSecret: secret });
  expect((await independent.request(origin + "/api/voice/plan", { method: "POST", headers: { origin, cookie, "content-type": "application/json" }, body })).status).toBe(200);
});
it("never bypasses an optional host authentication check", async () => {
  const api = createProductionVoiceApp({ providers, sessionSecret: secret, authenticate: async () => null });
  expect((await api.request(origin + "/api/voice/session", { method: "POST", headers: { origin } })).status).toBe(401);
});
it("explains missing provider configuration without invoking a model", async () => {
  const api = createProductionVoiceApp({ sessionSecret: secret });
  const response = await api.request(origin + "/api/voice/session", { method: "POST", headers: { origin } });
  expect(response.status).toBe(503); expect((await response.json()).error).toContain("GROQ_API_KEYS");
});

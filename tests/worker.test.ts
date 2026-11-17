import { expect, it } from "vitest";
import { workerApp } from "../apps/worker/index";
const env = { GROQ_API_KEY: "fixture-key", SESSION_SECRET: "a".repeat(64), HOST_ORIGIN: "https://voice.example" };
it("issues a signed session usable by another worker instance and rejects tampering", async () => {
  const response = await workerApp().request("https://worker.example/api/config", { headers: { origin: env.HOST_ORIGIN } }, env);
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  expect(cookie).toContain("voice-demo=");
  expect(response.headers.get("set-cookie")).toContain("Secure");
  const request = (session: string) => workerApp().request("https://worker.example/api/voice/plan", {
    method: "POST", headers: { origin: env.HOST_ORIGIN, cookie: session, "content-type": "application/json" }, body: "{}",
  }, env);
  // Valid session reaches request validation without contacting the provider.
  expect((await request(cookie)).status).toBe(400);
  expect((await request(cookie + "bad")).status).toBe(401);
});
it("rejects foreign origins and missing backend configuration", async () => {
  expect((await workerApp().request("https://worker.example/api/config", { headers: { origin: "https://other.example" } }, env)).status).toBe(403);
  expect((await workerApp().request("https://worker.example/api/config", {}, { ...env, SESSION_SECRET: "short" })).status).toBe(503);
});

it("accepts the plural key configuration", async () => {
  const { GROQ_API_KEY, ...configuration } = env;
  const response = await workerApp().request("https://worker.example/api/config", {}, { ...configuration, GROQ_API_KEYS: "fixture-one,fixture-two" });
  expect(response.status).toBe(200);
});

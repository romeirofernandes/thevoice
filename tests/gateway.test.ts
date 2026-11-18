import { createServer } from "node:http";
import { once } from "node:events";
import { expect, it, vi } from "vitest";
import { getRequestListener } from "@hono/node-server";
import { voiceGateway } from "../apps/voice-gateway";
it("forwards same-origin API bodies and cookies to the Worker without exposing backend secrets", async () => {
  const backend = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    res.setHeader("set-cookie", "voice-demo=signed; HttpOnly; Secure; SameSite=Strict; Path=/");
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ path: req.url, origin: req.headers.origin, cookie: req.headers.cookie, body: Buffer.concat(chunks).toString() }));
  });
  backend.listen(0, "127.0.0.1"); await once(backend, "listening");
  vi.stubEnv("VOICE_BACKEND_URL", `http://127.0.0.1:${(backend.address() as any).port}`);
  const front = createServer(getRequestListener(voiceGateway)); front.listen(0, "127.0.0.1"); await once(front, "listening");
  try {
    const base = `http://127.0.0.1:${(front.address() as any).port}`;
    const response = await fetch(base + "/api/voice/plan", { method: "POST", headers: { "content-type": "application/json", origin: "https://site.example", cookie: "voice-demo=old" }, body: '{"text":"scroll down"}' });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ path: "/api/voice/plan", origin: "https://site.example", cookie: "voice-demo=old", body: '{"text":"scroll down"}' });
    expect(response.headers.get("set-cookie")).toContain("voice-demo=signed");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await fetch(base + "/api/private")).status).toBe(404);
    const project = "00000000-0000-4000-8000-000000000000";
    const rotate = await fetch(base + "/api/platform/projects?id=" + project + "&operation=rotate", { method: "POST" });
    expect((await rotate.json()).path).toBe("/api/platform/projects/" + project + "/rotate");
  } finally { front.close(); backend.close(); vi.unstubAllEnvs(); }
});

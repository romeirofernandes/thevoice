import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { voiceDevServer } from "../packages/server/src/vite";
it("provides an actionable missing-key error locally and rejects foreign origins", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "voice-dev-api-"));
  vi.stubEnv("GROQ_API_KEYS", ""); vi.stubEnv("GROQ_API_KEY", "");
  let handler!: (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
  voiceDevServer().configureServer({ config: { root }, middlewares: { use: (_path, callback) => { handler = callback; } } });
  const server = createServer((req, res) => handler(req, res, () => {}));
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  try {
    const origin = `http://127.0.0.1:${(server.address() as any).port}`;
    let response = await fetch(origin + "/plan", { method: "POST", headers: { origin, "content-type": "application/json" }, body: "{}" });
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain(".env.voice.example");
    response = await fetch(origin + "/plan", { method: "POST", headers: { origin: "https://foreign.example" }, body: "{}" });
    expect(response.status).toBe(403);
    vi.stubEnv("GROQ_API_KEYS", "fixture-only");
    const session = await fetch(origin + "/session", { method: "POST", headers: { origin } });
    expect(session.status).toBe(200);
    const cookie = session.headers.get("set-cookie")!.split(";")[0];
    response = await fetch(origin + "/plan", { method: "POST", headers: { origin, cookie, "content-type": "application/json" }, body: "{}" });
    expect(response.status).toBe(400);
  } finally { server.close(); vi.unstubAllEnvs(); rmSync(root, { recursive: true, force: true }); }
});

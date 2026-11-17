import { it, expect, vi } from "vitest";
import { voiceClient } from "../packages/react/src/client";
it("acquires a session and refreshes it once after expiry before retrying a plan", async () => {
  const calls: string[] = []; let plans = 0;
  const fetcher = vi.fn(async (input: string) => {
    calls.push(input);
    if (input.endsWith("/session")) return Response.json({ ready: true });
    return ++plans === 1 ? Response.json({ error: "Authentication required." }, { status: 401 }) : Response.json({ message: "Ready.", steps: [] });
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    const client = voiceClient();
    expect((await client.planner({ text: "help", snapshot: { route: "/", revision: "1", capabilities: [] }, history: [] }, new AbortController().signal)).message).toBe("Ready.");
    expect(calls).toEqual(["/api/voice/session", "/api/voice/plan", "/api/voice/session", "/api/voice/plan"]);
  } finally { vi.unstubAllGlobals(); }
});

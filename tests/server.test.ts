import { it, expect, vi } from "vitest";
import {
  createVoiceApp,
  localProviders,
  groqProviders,
} from "@thevoice/server";
const provider = {
  plan: vi.fn(async () => ({ message: "Hello", steps: [] })),
  transcribe: vi.fn(async () => "go home"),
};
const body = {
  text: "go home",
  snapshot: { route: "/", revision: "1", capabilities: [] },
  history: [],
};
const request = (
  app: ReturnType<typeof createVoiceApp>,
  path = "/plan",
  extra: RequestInit = {},
) =>
  app.request(path, {
    method: "POST",
    headers: {
      Origin: "https://host.test",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    ...extra,
  });
it("requires origin and authenticated host identity", async () => {
  const app = createVoiceApp({
    providers: provider,
    allowedOrigins: ["https://host.test"],
    authenticate: async () => null,
  });
  expect((await request(app)).status).toBe(401);
  expect(
    (await request(app, "/plan", { headers: { Origin: "https://evil.test" } }))
      .status,
  ).toBe(403);
});
it("rejects malformed and oversized context before invoking a provider", async () => {
  const app = createVoiceApp({
    providers: provider,
    allowedOrigins: ["https://host.test"],
    authenticate: async () => ({ userId: "u", projectId: "p" }),
  });
  expect(
    (
      await request(app, "/plan", {
        body: JSON.stringify({ ...body, text: "x".repeat(4001) }),
      })
    ).status,
  ).toBe(400);
  expect(
    (await request(app, "/plan", { body: "x".repeat(300001) })).status,
  ).toBe(413);
});
it("returns validated plans with no-store and enforces per-user limits", async () => {
  const app = createVoiceApp({
    providers: provider,
    allowedOrigins: ["https://host.test"],
    authenticate: async () => ({ userId: "u", projectId: "p" }),
    rateLimit: { requests: 1, windowMs: 60000 },
  });
  const response = await request(app);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect((await request(app)).status).toBe(429);
});
it("validates audio MIME before transcription", async () => {
  const app = createVoiceApp({
    providers: provider,
    allowedOrigins: ["https://host.test"],
    authenticate: async () => ({ userId: "u", projectId: "p" }),
  });
  const form = new FormData();
  form.append("audio", new Blob(["secret"], { type: "text/plain" }));
  const response = await app.request("/transcribe", {
    method: "POST",
    headers: { Origin: "https://host.test" },
    body: form,
  });
  expect(response.status).toBe(415);
});
it("local adapters only contact explicitly configured endpoints", async () => {
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(
      JSON.stringify({
        message: { content: JSON.stringify({ message: "ok", steps: [] }) },
      }),
    ),
  );
  const p = localProviders({
    whisperUrl: "http://localhost:8080/inference",
    ollamaUrl: "http://localhost:11434",
    model: "qwen3:8b",
  });
  await p.plan(body, AbortSignal.timeout(1000));
  expect(String(fetcher.mock.calls[0][0])).toBe(
    "http://localhost:11434/api/chat",
  );
  fetcher.mockRestore();
});
it("provider failures never expose credentials", async () => {
  const app = createVoiceApp({
    providers: {
      ...provider,
      plan: async () => {
        throw new Error("secret-api-key");
      },
    },
    allowedOrigins: ["https://host.test"],
    authenticate: async () => ({ userId: "u", projectId: "p" }),
  });
  expect(await (await request(app)).text()).not.toContain("secret-api-key");
  expect(() => groqProviders({ apiKey: "" })).toThrow("backend");
});
it("rotates configured Groq keys and retries a rejected key without exposing it", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("", { status: 401 }))
    .mockResolvedValue(new Response(JSON.stringify({ text: "hello" })));
  try {
    const provider = groqProviders({
      apiKeys: ["first-test-key", "second-test-key"],
    });
    expect(
      await provider.transcribe(
        new Blob(["audio"], { type: "audio/wav" }),
        new AbortController().signal,
      ),
    ).toBe("hello");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(
      new Headers(fetcher.mock.calls[1][1]?.headers).get("Authorization"),
    ).toBe("Bearer second-test-key");
  } finally {
    fetcher.mockRestore();
  }
});

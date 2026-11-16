import { Hono } from "hono";
import { createVoiceApp, groqProviders } from "@thevoice/server";
type Bindings = {
  GROQ_API_KEY: string;
  HOST_ORIGIN: string;
  HOST_AUTH_URL: string;
  HOST_AUTH_SERVICE_TOKEN: string;
};
const app = new Hono<{ Bindings: Bindings }>();
app.all("/api/voice/*", async (c) => {
  const voice = createVoiceApp({
    allowedOrigins: [c.env.HOST_ORIGIN],
    providers: groqProviders({ apiKey: c.env.GROQ_API_KEY }),
    authenticate: async (request) => {
      // Your host verifies its existing session. Never accept a user ID supplied by the model.
      const response = await fetch(c.env.HOST_AUTH_URL, {
        headers: {
          Cookie: request.headers.get("Cookie") ?? "",
          Authorization: `Bearer ${c.env.HOST_AUTH_SERVICE_TOKEN}`,
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return null;
      const identity = (await response.json()) as {
        userId?: unknown;
        projectId?: unknown;
      };
      return typeof identity.userId === "string" &&
        typeof identity.projectId === "string"
        ? { userId: identity.userId, projectId: identity.projectId }
        : null;
    },
  });
  return voice.fetch(
    new Request(
      new URL(c.req.path.replace("/api/voice", "") || "/", c.req.url),
      c.req.raw,
    ),
  );
});
export default app;

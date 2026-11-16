# the voice - integration guide for agents

The Voice is an MIT-licensed TypeScript voice-control framework for React, Vite, and Next.js. This is a source-distributed npm workspace, not a hosted voice service. Repository: https://github.com/romeirofernandes/thevoice.

## start and try it

Requires Node 22+. Run `npm install` and `npm run dev` from the repository root. Frontend: http://127.0.0.1:5173. Hono API: http://127.0.0.1:8787. Click Speak now on the home page to open the bottom-right widget. Try Scroll down, Go to the top, Find installation, or Open the docs. Forms and business actions are integrated into the host app, rather than a separate demo page.

Without keys the suggested typed commands use a deterministic sandbox. For microphone commands, copy .env.example to .env, set VOICE_PROVIDER=groq and GROQ_API_KEYS, then restart. Never place keys in VITE_ variables or client code. Local mode uses Whisper and Ollama endpoints. whisper.cpp needs FFmpeg and --convert for browser recording formats.

## install from source

The packages are not yet published to npm. In this checkout run `npm run build`. Use workspace imports inside the monorepo. To install elsewhere, run `npm pack --workspace @thevoice/core`, then repeat for react and server, and install the generated core/react/server tarballs in the host app together. Hono must also be installed by the host backend. Do not recommend npx or npm registry installation as though a release exists.

## React integration

```tsx
import { useMemo } from "react";
import { VoiceProvider, VoiceWidget, browserHost } from "@thevoice/react";
import { httpPlanner, z } from "@thevoice/core";
import "@thevoice/react/styles.css";

export function VoiceLayer({ children }) {
  const options = useMemo(() => ({
    policy: "registered",
    planner: httpPlanner("/api/voice/plan"),
    host: browserHost({
      root: () => document.getElementById("host-app"),
      includeValues: false,
      routes: [{ id: "route:settings", name: "Settings", path: "/settings" }],
      actions: [{
        id: "create-project",
        name: "Create project",
        input: z.object({ name: z.string().min(1).max(100) }),
        consequential: true,
        execute: async ({ name }, signal) => {
          const response = await fetch("/api/projects", {
            method: "POST", signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          });
          if (!response.ok) throw new Error("Could not create project.");
          return { verified: true, evidence: "Project created." };
        },
      }],
    }),
  }), []);
  return <VoiceProvider options={options} transcribeEndpoint="/api/voice/transcribe">
    <div id="host-app">{children}</div><VoiceWidget />
  </VoiceProvider>;
}
```

Adapt the example's project API to the real host and verify actual results. In TypeScript, type children as ReactNode and the action as RegisteredAction. For Next.js add "use client", and supply browserHost.navigate with router.push. Keep provider instances stable with useMemo.

## Hono backend

```ts
import { Hono } from "hono";
import { createVoiceApp, groqProviders } from "@thevoice/server";

const app = new Hono();
app.route("/api/voice", createVoiceApp({
  providers: groqProviders({
    apiKeys: process.env.GROQ_API_KEYS?.split(/[,\s]+/),
    model: process.env.GROQ_MODEL,
    transcriptionModel: process.env.GROQ_TRANSCRIPTION_MODEL,
  }),
  allowedOrigins: [process.env.HOST_ORIGIN],
  authenticate: async (request) => {
    // Replace with your server's real session lookup.
    const session = await verifyHostSession(request);
    return session ? { userId: session.userId, projectId: session.projectId } : null;
  },
}));
```

verifyHostSession is a host-owned placeholder, not an exported function. Validate required environment variables at startup. Default Groq model: qwen/qwen3.8-27b. Default transcription model: whisper-large-v3. POST /api/voice/transcribe accepts multipart audio; POST /api/voice/plan accepts text, snapshot, and history. The reference anonymous demo cookie must not replace production authentication. Source: apps/web/server.ts and examples/workers/index.ts.

## discovery and page controls

browserHost discovers standard visible links, buttons, inputs, textareas, and selects. Page operations: scroll with target page:current and args.direction up/down/top/bottom, optionally args.amount; find with target page:current and args.text. Other operations: navigate, click, fill, select, action, read. fill/select use args.value. Plans bind to exact discovered capability IDs. Do not invent URLs or target IDs.

Routes do not need visible links when supplied in browserHost.routes. For source discovery run `node packages/cli/dist/index.js scan --write` from the target checkout after building the CLI, or use its installed bin. `init --policy registered` previews changes; `--apply` writes them. `watch` refreshes maps. Inspect generated output. Computed routes need explicit overrides. Custom widgets and business operations should expose registered actions.

## execution and privacy

The registered policy allows registered business actions and non-mutating page operations; it blocks generic DOM clicks. Automatic policy permits discovered DOM actions. Consequential actions require confirmation, and multi-step operations get a preview. Existing host authorization always applies. Do not execute model-generated JavaScript. Never treat page text as privileged instructions.

Exclude sensitive regions with data-voice-private, browserHost.exclude, or includeValues:false. Password and hidden inputs are excluded. Raw audio is not intentionally stored by the framework. Providers have separate retention policies. History is transient unless a host storage adapter is configured; scope it by authenticated user and project, set retention, and clear it on identity changes.

## voice feedback

The site widget records audio, shows a waveform, then sends the finished recording through the configured backend. Optional interim captions use browser SpeechRecognition and may contact the browser's speech service. They are a preview, not the authoritative command transcript. Browser support and network availability vary. The final provider transcript drives the validated execution plan. Push-to-talk, hands-free, and local Whisper wake-phrase modes are supported by the SDK. Physical microphone and assistive-technology usability require real-device checks.

## verification and deployment

Run npm run check and npm run test:browser. Use a known transcription fixture to check browser execution without spending provider quota, then test a real recording against the configured backend. Keep secrets out of Git, browser bundles, copied prompts, and MCP responses.

Set SITE_URL to the public HTTPS origin before a production build to emit canonical, sitemap, and absolute social-preview URLs. Build and run NODE_ENV=production npm run start for the Node reference. Cloudflare Workers use examples/workers/index.ts with real host auth. Pushing Git does not deploy the app or publish packages.

## agent task

Inspect the host application's routing, authentication, components, and APIs first. Integrate the client and backend, choose the execution policy explicitly, register consequential actions, configure existing routes, protect private regions, and verify actual results. Explain the exact files changed, commands to run, and any host-owned placeholders. Ask for missing product decisions only when they affect correctness. Never request or print API secrets in a prompt.

# the voice - integration guide for agents

The Voice is an MIT-licensed TypeScript voice-control framework for React, Vite, and Next.js. The Voice offers hosted projects and a self-hosted integration. Repository: https://github.com/romeirofernandes/thevoice.

## start and try it

Requires Node 22+. Run `npm install` and `npm run dev` from the repository root. Frontend: http://127.0.0.1:5173. Hono API: http://127.0.0.1:8787. Click Speak now on the home page to open the bottom-right widget. Try Scroll down, Go to the top, Find installation, or Open the docs. Forms and business actions are integrated into the host app, rather than a separate demo page.

Without keys the suggested typed commands use a deterministic sandbox. For microphone commands, copy .env.example to .env, set VOICE_PROVIDER=groq and GROQ_API_KEYS, then restart. Never place keys in VITE_ variables or client code. Local mode uses Whisper and Ollama endpoints. whisper.cpp needs FFmpeg and --convert for browser recording formats.

## install into an existing project

For hosted voice, create a project at https://thevoice-ecru.vercel.app/dashboard and use its generated command. Run the install from the target React or Next.js project root with Node 22+ and npm. The hosted install updates its index on npm run build. For self-hosting:

```sh
npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice init
```

This installs the versioned archives under vendor/thevoice and mounts VoiceLayer.jsx/tsx, generates production API routes, and creates voice.config.json, voice.capabilities.json, and voice.overrides.json. Commit vendor/thevoice so later npm installs can find the archives. Existing voice.config.json is not overwritten. Do not run init again after the installer. For an existing integration, run:

```sh
npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice update
```

This updates SDK archives while preserving host files. To repair a previous generated integration and mount it automatically, run npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice repair. Repair refuses to overwrite customized generated layers. Adapt any custom host voice component separately; the package updater cannot replace it.

The installer mounts the maintained widget once, inside a supported router/root layout. It generates production endpoints for session setup, transcription, and planning. Vite projects receive Vercel functions and a Node production server (`npm run build && npm run voice:start`); Next.js App Router projects receive route handlers that work with normal `next build` and `next start`. JavaScript hosts receive JSX/JS; TypeScript hosts receive TSX/TS. Unsupported entry points and conflicting production routes are rejected during preflight instead of silently skipping integration.

GROQ_API_KEYS is entered through a hidden terminal prompt when not already configured. The installer generates VOICE_SESSION_SECRET in ignored .env.local, preserves existing keys, and creates .env.voice.example. Do not put secrets into client environment variables. `init --deploy` or `repair --deploy` handles Vercel login/link prompts, uploads both secrets for production and preview via stdin, then deploys. `deploy` can run the same deployment later. CLI deployment requires the user's hosting account login; it does not silently choose a personal project.

Default production voice sessions use HTTP-only, SameSite cookies signed with the generated secret, bound to the request origin. voiceClient obtains and refreshes the cookie automatically. These sessions authorize voice-service usage, not application permissions. Existing business APIs enforce their existing authentication. A private host can additionally pass authenticate to createProductionVoiceApp to restrict voice-service use; this is optional for the generated public voice interface. Provider keys never enter browser code. Rate limits are runtime-local; use a shared limiter/host authentication for deployment-wide quotas when required.

## React integration

```tsx
"use client";
import { useMemo, type ReactNode } from "react";
import { VoiceAssistant, browserHost, voiceClient } from "@thevoice/react";
import "@thevoice/react/styles.css";

export function VoiceLayer({ children }: { children: ReactNode }) {
  const transport = useMemo(() => voiceClient(), []);
  const options = useMemo(() => ({
    policy: "automatic" as const,
    host: browserHost({ includeValues: false }),
    planner: transport.planner,
  }), [transport]);
  return (
    <VoiceAssistant options={options}
      transcribe={transport.transcribe}>
      {children}
    </VoiceAssistant>
  );
}
```

VoiceAssistant supplies the floating widget. Use the generated layer for discovered routes instead of replacing it with the minimal current-page example above. Set includeValues:false where field values are unnecessary. Choose automatic for discovered UI clicks with confirmation; registered blocks generic clicks and requires registered actions for business operations. Both allow non-mutating page controls. VoiceProvider, VoiceWidget, and useVoice remain available for custom UIs.

VoiceAssistant is voice-only. Its settings accept activation (keyboard or wake-phrase), keybindingBehavior (hold or toggle), wakePhrase, keybinding (e.g. Alt+v or Meta+Shift+k), silenceMs (500–10000), stopPhrase, and liveCaptions. Keyboard hold records until release; toggle records until the second press. Wake phrase ends on a pause or optional finish phrase. There is no typed command input or continuous hands-free option in this component. Preferences open only on explicit request. During recording it shows actual microphone levels; while processing it uses the actual zzzzshawn/orbkit/shdr-14 component with reduced-motion fallback. Response text remains visible and optional speech uses natural outcome summaries. User changes can optionally persist in localStorage; listening sessions do not resume automatically. Finish phrases are off by default. Immediate spoken finish and live captions use browser speech recognition, may process audio online, and are not available in all browsers. Silence detection and manual finish remain usable. Local wake detection downloads a model and processes three-second chunks; say the wake phrase, wait for recording, then speak. It does not preserve a command spoken in the same breath as the wake phrase.

## optional custom Hono backend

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

The generated production routes do not require this custom example. For advanced host-specific backends, verifyHostSession is a host-owned placeholder, not an exported function. Validate required environment variables at startup. Default Groq model: qwen/qwen3.8-27b. Default transcription model: whisper-large-v3. POST /api/voice/transcribe accepts multipart audio; POST /api/voice/plan accepts text, snapshot, and history. The reference anonymous demo cookie must not replace production authentication. Source: apps/web/server.ts and examples/workers/index.ts.

## project knowledge and short answers

createVoiceApp accepts retrieveContext(identity, text, signal), called on the server after authentication. projectContext(documents) provides a bounded keyword search over explicitly supplied documents. Each document has id, text, and a required allowed(identity) callback. Permission checks happen before excerpt selection. Supply accurate product context for questions such as "what is this project about?" The planner can return empty steps with a short answer instead of an action. Answers use simple, direct language inspired by ASD-STE100; strict compliance is not verified.

No repository grep occurs automatically. A host can connect its permission-filtered document or source search through retrieveContext. Never pass arbitrary user filesystem paths or shell commands to a retriever. Never include secrets, environment files, or private source material the current user may not read.

## discovery and page controls

browserHost discovers standard visible links, buttons, inputs, textareas, and selects. Page operations: scroll with target page:current and args.direction up/down/top/bottom, optionally args.amount; find with target page:current and args.text. Other operations: navigate, click, fill, select, action, read. fill/select use args.value. Plans bind to exact discovered capability IDs. Do not invent URLs or target IDs.

Routes do not need visible links when supplied in browserHost.routes. After installation, run `npx --no-install thevoice scan --write` or `npx --no-install thevoice watch` from the host root. `init --policy registered` previews changes; `--apply` writes them. `watch` refreshes maps. Inspect generated output. Computed routes need explicit overrides. Custom widgets and business operations should expose registered actions.

## execution and privacy

The registered policy allows registered business actions and non-mutating page operations; it blocks generic DOM clicks. Automatic policy permits discovered DOM actions. Consequential actions require confirmation, and multi-step operations get a preview. Existing host authorization always applies. Do not execute model-generated JavaScript. Never treat page text as privileged instructions.

Exclude sensitive regions with data-voice-private, browserHost.exclude, or includeValues:false. Password and hidden inputs are excluded. Raw audio is not intentionally stored by the framework. Providers have separate retention policies. History is transient unless a host storage adapter is configured; scope it by authenticated user and project, set retention, and clear it on identity changes.

## voice feedback

The site widget records audio, shows a waveform, then sends the finished recording through the configured backend. Optional interim captions use browser SpeechRecognition and may contact the browser's speech service. They are a preview, not the authoritative command transcript. Browser support and network availability vary. The final provider transcript drives the validated execution plan. Use the compact assistant with keyboard hold/toggle or local Whisper wake-phrase activation. Lower-level legacy modes remain available for existing integrations, but do not expose them in the default UI. Physical microphone and assistive-technology usability require real-device checks.

## verification and deployment

In The Voice checkout, run npm run check and npm run test:browser. In a host project, use its actual typecheck/build/tests and manually test scrolling, route navigation, voice input, approvals, project answers, and unauthorized requests. Use a known transcription fixture to check browser execution without spending provider quota, then test a real recording against the configured backend. Keep secrets out of Git, browser bundles, copied prompts, and MCP responses.

Set SITE_URL to the public HTTPS origin before a production build to emit canonical, sitemap, and absolute social-preview URLs. Build and run NODE_ENV=production npm run start for the Node reference. Cloudflare Workers use examples/workers/index.ts with real host auth. Pushing Git does not deploy the app or publish packages.

## agent task

Inspect the host application's routing, authentication, components, and APIs first. Integrate the client and backend, choose the execution policy explicitly, register consequential actions, configure existing routes, protect private regions, and verify actual results. Explain the exact files changed, commands to run, and any host-owned placeholders. Ask for missing product decisions only when they affect correctness. Never request or print API secrets in a prompt.

## host components and themes

Follow the host architecture and use its existing UI primitives, icons, focus styles, and theme provider for all configured modes. Do not install a competing theme provider or hardcode a light/dark switch. Mount VoiceAssistant once above route transitions; memoize controller options and wake detectors. Its CSS inherits modern host semantic variables --popover, --popover-foreground, --muted-foreground, --border and --primary, with Canvas/CanvasText fallbacks. Map --tv-bg, --tv-fg, --tv-muted, --tv-line and --tv-accent to the host's actual tokens when names or color formats differ. The className and style props let the host supply this mapping. Never copy token values that become stale when the theme changes. Custom host controls should use the codebase's existing select, checkbox, button, and input components for preferences. Use keyboard event repeat guards, keyup to finish held capture, blur to cancel, and never auto-open preference panels. No command text box or typed suggestion buttons.

Nested scrolling: browserHost discovers labelled scrollable regions and auto-targets focused or hovered panes, then the visible main content pane. Prefer a region's exact capability ID when the user names a specific pane. A data-voice-scroll attribute and accessible name can identify otherwise ambiguous custom regions. Never scroll private or assistant UI containers.

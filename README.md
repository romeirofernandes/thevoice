# the voice

![the voice - a voice for every interface](apps/web/public/og.png)

a TypeScript framework that lets people use your React app with their voice. scrolling, finding something on a page, filling a form, opening a route, or running a workflow - from a component inside your own codebase.

React · Tailwind CSS · Hono · Groq or local models · MIT

## why i made this

so whenever i was building something for a hackathon, onboarding was always this long form that somebody had to sit and fill out. i started adding a microphone instead. speak, transcribe it, give the text to an LLM, and let it work out the fields.

i used the same idea in [Unified](https://github.com/romeirofernandes/unified), and then started wondering why it had to stop at forms. if you can describe what you want to do, why can't the app just do it?

and for somebody with a motor disability, that question matters a lot more than saving a few clicks. scrolling, clicking a button, or getting through a form can be the thing that gets in the way. i wanted to build the framework for making those interactions possible through speech.

the first version leaned too hard into looking interesting and wasn't clear enough about how to actually use it. so the site now uses the thing it's explaining. click **Speak now**, and control the page you're already on.

## try it in two minutes

requires **Node 22 or newer**.

```sh
git clone https://github.com/romeirofernandes/thevoice.git
cd thevoice
npm install
npm run dev
```

open **http://127.0.0.1:5173**. this starts the frontend on **5173** and the Hono backend on **8787**. you do not need to start another server.

1. click **Speak now** on the home page or at the bottom-right as you browse. the widget opens in the bottom-right corner.
2. choose **Scroll down**, **Go to the top**, **Find installation**, or **Open the docs**. the suggestions change the actual page, and work without API keys.
3. to use your microphone, configure a provider below. click the mic, say what you want, then click it again to finish. with a configured provider, Speak now also starts recording when it is ready.

![the on-page voice widget with command suggestions](docs/images/speak-now.png)

**live feedback:** the widget shows microphone activity, recording/transcription status, the final transcript, and what happened. optional **Live captions** previews your words while speaking where the browser supports SpeechRecognition. that preview may use your browser's online speech service. the final backend transcript is the one used for execution.


## connect speech and an LLM

```sh
cp .env.example .env
```

edit `.env`, then restart `npm run dev`:

```dotenv
VOICE_PROVIDER=groq
GROQ_API_KEYS=your_backend_key
GROQ_MODEL=qwen/qwen3.8-27b
GROQ_TRANSCRIPTION_MODEL=whisper-large-v3
```

`GROQ_API_KEYS` accepts comma-separated keys. keys stay on the backend, never in browser code or Git. the adapter handles retries and cooldowns when a key is unavailable. provider quotas still apply.

for local inference, set `VOICE_PROVIDER=local`, start Whisper and Ollama, and configure `WHISPER_URL`, `OLLAMA_URL`, and `OLLAMA_MODEL`. with whisper.cpp, install FFmpeg and start whisper-server with `--convert` so it can read browser recordings. without a provider, the suggested typed examples use a deterministic interpreter.

## how it works

```mermaid
flowchart LR
  A[voice or typed request] --> B[transcript]
  B --> C[backend planner]
  D[allowed controls, routes and actions] --> C
  C --> E[validated plan]
  E --> F[approval when needed]
  F --> G[browser executes and checks results]
```

microphone recordings go to `/api/voice/transcribe`. the transcript and allowed app context go to `/api/voice/plan`. the browser SDK validates the returned steps and executes them through your app. the LLM never gets to run arbitrary JavaScript.

standard controls are discovered from the live page. routes can come from source discovery or an explicit map, so a page doesn't need a visible menu link. business operations use registered actions backed by your own APIs. when your UI changes, the live snapshot changes too. regenerate source maps when you add routes.

## put it in your app

For a local one-command package installation into an existing React or Next project, run `node scripts/install-into.mjs /absolute/path/to/project` from this checkout. Then follow the [host testing guide](docs/testing-in-another-project.md) to mount the generated layer and connect your existing authentication. The installer does not publish packages or invent host permissions.

`VoiceAssistant` provides a floating widget, configurable shortcut and silence delay, optional local wake detection, captions, finish phrase, and opt-in device preferences. `createVoiceApp.retrieveContext` can supply permission-filtered project knowledge; `projectContext` searches explicitly supplied documents.

this is currently a **source distribution**. the packages are not published to npm yet, so don't expect `npm install @thevoice/react` to work from the registry.

inside this workspace, use the package imports directly. for another project, build and pack the client and backend packages:

```sh
npm run build
npm pack --workspace @thevoice/core
npm pack --workspace @thevoice/react
npm pack --workspace @thevoice/server
```

install the three generated tarballs together in your host project using their actual paths:

```sh
npm install /path/to/thevoice/thevoice-core-0.1.0.tgz \
  /path/to/thevoice/thevoice-react-0.1.0.tgz \
  /path/to/thevoice/thevoice-server-0.1.0.tgz
```

then add a client layer:

```tsx
"use client";

import { useMemo, type ReactNode } from "react";
import { VoiceProvider, VoiceWidget, browserHost } from "@thevoice/react";
import { httpPlanner } from "@thevoice/core";
import "@thevoice/react/styles.css";

export function VoiceLayer({ children }: { children: ReactNode }) {
  const options = useMemo(() => ({
    policy: "automatic" as const,
    planner: httpPlanner("/api/voice/plan"),
    host: browserHost({
      root: () => document.getElementById("my-app"),
      includeValues: false,
      routes: [{ id: "route:home", name: "Home", path: "/" }],
    }),
  }), []);

  return (
    <VoiceProvider options={options} transcribeEndpoint="/api/voice/transcribe">
      <div id="my-app">{children}</div>
      <VoiceWidget />
    </VoiceProvider>
  );
}
```

this layer needs the backend endpoints too. use [`createVoiceApp`](packages/server/README.md) with your actual session authentication and allowed origins. the runnable reference is [`apps/web/server.ts`](apps/web/server.ts). the [full integration guide](docs/agent-guide.md) explains registered actions and the host-owned pieces.

choose `automatic` for discovered DOM controls, or `registered` to require explicit business actions and block generic clicks. both support non-mutating page controls. consequential actions need confirmation, and bulk workflows get a preview. Next.js integrations should pass the router's navigation function - see the [client example](examples/next/voice-layer.tsx).

the [CLI](packages/cli/README.md) can preview setup and generate a capability map locally:

```sh
npm run build --workspace @thevoice/cli
node packages/cli/dist/index.js scan --write
```

when integrating another project, run the installed CLI from that project's root. `init --policy automatic` or `init --policy registered` previews the setup before `--apply` writes changes. source discovery is best effort, so inspect its output.

## give it to your coding agent

on `/docs`, **Copy page for AI** copies an integration prompt with the page's code examples. **Open Markdown** gives you the plain-text reference. `/llms.txt` points to the docs and `/llms-full.txt` contains the full agent guide.

there's also a local read-only MCP server:

```sh
npm run build --workspace @thevoice/mcp
```

add this to your MCP client, replacing the path with your checkout:

```json
{
  "mcpServers": {
    "the-voice": {
      "command": "node",
      "args": ["/absolute/path/to/thevoice/packages/mcp/dist/stdio.js"]
    }
  }
}
```

restart the client and ask your agent to use `get_integration_guide` or `search_docs`. it can also read `thevoice://docs/integration` or use the `integrate_the_voice` prompt. the MCP bundles knowledge for integration, and doesn't need your Groq keys or read your source files. [MCP details](packages/mcp/README.md).

## what's in the repo

| package | job |
| --- | --- |
| `@thevoice/core` | plan validation, approvals, dependent execution, conversation state |
| `@thevoice/react` | DOM discovery, registered actions, hooks, widget, voice modes |
| `@thevoice/server` | Hono endpoints, authentication hooks, Groq and local adapters |
| `@thevoice/cli` | local source discovery and integration scaffolding |
| `@thevoice/mcp` | docs, search, resources, and prompts for coding agents |
| `apps/web` | the site, on-page voice demo, and docs |

## privacy and the practical bits

you own the backend and choose the providers. that doesn't mean cloud inference happens on the user's device. audio goes to your transcription provider, and the transcript plus allowed context goes to your planner. local transcription alone doesn't make cloud planning local.

mark sensitive regions with `data-voice-private`, use an exclusion selector, and turn off field values when they aren't needed. password and hidden inputs are excluded. the framework doesn't intentionally store raw audio. history is transient unless you supply a storage adapter with a user/project scope and retention policy.

English and desktop browsers are the starting point. custom widgets, canvas controls, computed routes, and business logic may need explicit integration. it can't discover a server-only route out of nowhere, bypass permissions, or undo an operation your backend has committed. and real-device checks with people who rely on speech input still matter - automated browser tests don't establish accessibility by themselves.

## build, test, deploy

```sh
npm run check
npx playwright install chromium firefox webkit
npm run test:browser
```

for the production Node reference, set `SITE_URL` to your public HTTPS origin before building, and configure your real `ALLOWED_ORIGINS` and provider secrets:

```sh
SITE_URL=https://your-domain.example npm run build
SITE_URL=https://your-domain.example NODE_ENV=production npm run start
```

`SITE_URL` supplies canonical links, the sitemap, and absolute social-preview URLs. the site includes an Open Graph/Twitter image, crawler-readable HTML, and an on-page voice demo. regenerate the share card with `node scripts/generate-social-image.mjs` after installing Chromium.

the reference serves both the built site and API on port 8787 in production. its anonymous demo session is only for the demo. use your actual host authentication for production actions. a [Cloudflare Workers example](examples/workers/index.ts) is included too. pushing this repo doesn't deploy either service or publish the packages.

## more context

- [the spec](spec.md)
- [implementation tickets](.scratch/the-voice/issues)
- [domain glossary](GLOSSARY.md)
- [verification notes](docs/verification/results.md)
- [real-device checklist](docs/verification/manual-checks.md)
- [licenses and third-party notices](THIRD_PARTY_NOTICES.md)

MIT licensed. built by [romeiro](https://romeiro.dev) and his agents.

try it in your app, break it in a useful way, and tell me what got in the way. cheers :)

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

the hosted setup starts in the [dashboard](https://thevoice-ecru.vercel.app/dashboard). create an account with a passkey, add your app’s origin, and copy the install command. it installs a versioned SDK, adds the widget, and refreshes the app’s capability index before each `npm run build`. then deploy your app as usual.

the index picks up static Next.js App Router pages, literal React routes, and labels it can read from Next.js page source. add an optional `voice.context.md` at the app root for product information you want the assistant to reference. treat that file as frontend content. its relevant sections may be sent to the hosted voice service with a request.

use the app dashboard to see the last index version that made a request, requests this month, and failures. hosted voice sends audio and selected context to The Voice for transcription and interpretation. existing app permissions still apply to every operation.

for a private app, turn on **require an app user session** and set `tokenEndpoint` in `voice.config.json`. your same-origin POST endpoint checks the current app session, then POSTs `{"userId":"<app user ID>"}` to the project’s hosted `/token` endpoint. send the server key as a Bearer token from server code and return the token response to the widget. this keeps the app’s account system in charge of who can use its quota.

### self-hosting

from the React/Vite or Next.js App Router project you want to install it in:

```sh
npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice init
```

the installer mounts the widget, connects the router, generates production API routes and a session-signing key, and asks for your Groq keys without echoing them. it writes server secrets to ignored `.env.local` and creates `.env.voice.example`. there's no custom widget to build and no placeholder authentication function to fill in for the default voice interface.

for Vercel setup and deployment in the same command:

```sh
npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice init --deploy
```

that opens Vercel's normal login and project-link flow, uploads the server secrets, and deploys. for an older generated setup use `repair` instead of `init`. custom integration files and conflicting routes are preserved; the installer stops and explains a conflict before changing files.

locally, run your usual `npm run dev`. to check a Vite production build, run `npm run build && npm run voice:start`. Next.js uses its normal build/start commands. generated Vercel functions work with Git-connected deployments once the secrets have been uploaded.

voice sessions authorize the assistant service. your app's APIs still enforce their existing permissions. custom business actions can be registered when the UI alone cannot represent an operation. API keys stay on the server, and no provider key or signing key is included in the browser bundle.

Node 22+, Git and npm are required. the SDK is currently installed from source archives; the hosted installer is distributed as a versioned archive served by the dashboard site.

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

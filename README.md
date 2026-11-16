# the voice

a voice-control framework for React apps. people say what they want, your app handles the actions, and you own the backend and provider configuration.

built with TypeScript, React, Tailwind CSS, and Hono. MIT licensed.

## run it

Node 22 or newer is required.

```sh
npm install
npm run dev
```

open http://127.0.0.1:5173 for the landing, `/playground` for a working host integration, or `/docs` for the integration guide.

the no-key playground uses a deterministic interpreter for its suggested typed commands - the actions change real app state, but it isn't pretending to be an LLM. for voice input and open-ended requests:

```sh
cp .env.example .env
```

set `VOICE_PROVIDER=groq` and `GROQ_API_KEYS` (comma-separated) in `.env`, then restart. credentials stay on the backend. alternatively set `VOICE_PROVIDER=local`, start Whisper and Ollama, and configure their endpoints and installed model. with whisper.cpp, install FFmpeg and start whisper-server with `--convert` to accept browser recordings.

## what is here

- `@thevoice/core` validates plans, applies execution policy, binds approvals, and runs dependent steps
- `@thevoice/react` supplies DOM discovery, registered actions, an accessible widget, headless hooks, and voice modes
- `@thevoice/server` supplies authenticated Hono endpoints and independent Groq/local provider adapters
- `@thevoice/cli` previews setup changes and generates capability maps without uploading source
- the web app supplies the landing, docs, and playground

these are source-distributed workspace packages. registry publication and production deployment are separate operations. build them and use `npm pack --workspace <package-name>` to install tarballs in another project. install the core tarball before packages that depend on it.

## verify

```sh
npm run check
npx playwright install chromium firefox webkit
npm run test:browser
```

for the production Node reference:

```sh
npm run build
NODE_ENV=production npm run start
```

set `ALLOWED_ORIGINS`, `PORT`, and provider environment variables for your deployment. the anonymous cookie in the reference playground is only for that sandbox. integrate your actual host authentication using `createVoiceApp` before exposing production actions.

## the boundaries

English and major desktop browsers are the initial target. custom widgets need annotations or registered actions. the framework can't infer every business workflow, bypass app authorization, or undo a committed operation. it reports attempted but unverified clicks honestly.

conversation context is session-only by default. persistent history uses a developer-supplied storage adapter scoped to the authenticated user and project. raw audio is not intentionally stored by the framework. your chosen provider has its own processing and retention policy.

wake-phrase mode uses an opt-in local Whisper recognizer with a first-use model download. it is heavier than a dedicated keyword detector, so real-device performance needs verification. no Picovoice dependency is included.

## documentation

- [product specification](spec.md)
- [implementation tickets](.scratch/the-voice/issues)
- [domain glossary](GLOSSARY.md)
- [Next.js integration example](examples/next/voice-layer.tsx)
- [Workers integration example](examples/workers/index.ts)
- [real-device verification checklist](docs/verification/manual-checks.md)
- [third-party notices](THIRD_PARTY_NOTICES.md)

artwork is generated with Renaissance engraving and dither references. the landing combines that with the VengeanceUI scroll dissolve, beUI controls, and a theme transition adapted from Unified. the framework is the point - try it in an app and see where it needs better integration.

## where the backend lives

`apps/web/server.ts` is the runnable Hono backend for this repository. `packages/server` is the reusable backend package developers install in their own apps. `npm run dev` starts both the API at http://127.0.0.1:8787 and the frontend at http://127.0.0.1:5173. Vite proxies `/api` to Hono.

open `/playground` on the frontend, click **start speaking**, say a command, and click **finish recording**. or type a request and send it. the local ignored `.env` selects the real provider. `/api/config` shows which provider is active without exposing credentials.

- `POST /api/voice/transcribe` sends the recording to the selected transcription provider
- `POST /api/voice/plan` converts the transcript and allowed app context into validated actions
- the React SDK executes those actions inside the host app, using the user's existing permissions

scrolling and visible-text search are built-in page operations. buttons, form controls, live links, generated route maps, and registered business actions provide other capabilities. an existing route does not need a visible menu link if it is included in the generated or explicit route map. arbitrary unlisted server routes and custom canvas interactions still need integration - the model cannot prove they exist by guessing.

pushing the repository does not deploy either service. credentials remain local and must be configured separately in a deployment.

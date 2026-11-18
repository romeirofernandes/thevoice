# Try The Voice in an existing project

Use Node 22+, Git, and npm. Run from the React/Vite or Next.js App Router project directory containing package.json:

```sh
npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice init
```

For a previous generated integration, use `repair` instead of `init`. Customized layers and conflicting routes are preserved; resolve the reported conflict before retrying. Keep `vendor/thevoice` in the host repository so clean installs can find the SDK archives.

The command mounts one VoiceAssistant across pages, connects a detected BrowserRouter or Next router, scans routes, and generates session, transcription, and planning endpoints. Enter your Groq keys at the hidden terminal prompt. The installer writes the keys and a generated session-signing secret to ignored `.env.local`, and creates `.env.voice.example`. Never place these values in VITE_ or NEXT_PUBLIC_ variables.

## Run locally and in production

Start the app with its usual `npm run dev`. No extra development backend process is required.

For Vite production locally:

```sh
npm run build
npm run voice:start
```

Next.js uses its normal build and start commands. For installation, Vercel login/project linking, server-secret upload, and deployment together:

```sh
npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice init --deploy
```

Use `repair --deploy` for an existing generated integration, or `deploy` after installation. Vercel account login and selecting the intended project are interactive. Production and preview secrets are uploaded through stdin. Subsequent Git-connected deployments reuse those settings.

## Check the experience

1. Visit two pages. Confirm exactly one assistant remains in the bottom-right corner.
2. Hold Alt+V, say “scroll down”, then release. Confirm the intended scrollable pane moves and the reply appears in the widget.
3. Switch the shortcut behavior to press/press. Press once, speak, then press again to send.
4. Enable live captions and speak. Confirm the microphone waveform responds even if the browser's caption service is unavailable.
5. Choose wake-phrase activation explicitly. Wait for its local model, say the wake phrase, wait for capture, and speak. End with the configured pause or finish phrase. The local wake detector does not preserve a command spoken in the same breath as the wake phrase.
6. Enable Remember on this device, reload, and check preferences. Microphone permission and an active listening session are never restored automatically.
7. Ask to open a discovered route, including one without a visible link. An unknown route must not be invented.
8. Test a consequential action and its approval. Existing app APIs must still reject operations that the signed-in user cannot perform.
9. Inspect the browser bundle: neither the Groq key nor VOICE_SESSION_SECRET should appear.

The generated HTTP-only signed cookie authorizes the voice service; it does not grant app permissions. Private applications can additionally require host authentication through createProductionVoiceApp.authenticate. Default rate limits are runtime-local, not deployment-wide quotas.

## Optional project knowledge and actions

Standard controls are discovered from the live page. Route scanning is best effort; computed routes may need overrides. Business operations that cannot be represented by the UI need registered actions.

For accurate product answers, supply approved context through retrieveContext(identity, text, signal). projectContext searches explicitly supplied documents and checks allowed(identity) before selecting excerpts. No repository grep runs automatically. Never accept arbitrary source paths or shell commands from users, or expose environment files and private data as model context.

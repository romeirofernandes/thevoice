# Try The Voice in an existing project

Use Node 22 or newer. Commit your host project's current changes first. The installer adds npm dependencies, four local package archives under `vendor/thevoice`, and new integration files. It refuses to overwrite an existing Voice setup. Packages do not need an npm release for this local test.

From any directory, run this command with the actual host path:

```sh
node /Users/romeiro/.t3/projects/thevoice/scripts/install-into.mjs /absolute/path/to/your/project
```

The installer builds and packs the current checkout, installs those packages in the host, scans supported routes, and creates `voice.config.json`, `voice.capabilities.json`, `voice.overrides.json`, and `src/voice/VoiceLayer.tsx` plus `server.ts` (or `voice/` when there is no src directory). Commit `vendor/thevoice` with the host so npm can reinstall its dependencies later.

## Mount the widget on all pages

For Next App Router, import the generated VoiceLayer in the root `app/layout.tsx` or `src/app/layout.tsx`, then wrap the existing children inside the body:

```tsx
<body><VoiceLayer>{children}</VoiceLayer></body>
```

For React/Vite, wrap your existing application inside the router in `main.tsx`:

```tsx
<BrowserRouter><VoiceLayer><App /></VoiceLayer></BrowserRouter>
```

For React Router, supply `navigate: path => navigate(path)` in the generated browserHost configuration using useNavigate. The Next scaffold already supplies router.push. The floating component is VoiceAssistant. You can replace its UI with useVoice and keep the same controller.

## Connect the backend

The generated server factory needs your existing session verification. This cannot be inferred securely from an arbitrary project. It must return `{ userId, projectId }` for the authenticated request or null for an unauthenticated request. Keep the Groq key in the server environment.

For a Next App Router project, install `hono` (the installer does this), create `app/api/voice/[[...route]]/route.ts`, and adapt the session import to your app:

```ts
import { Hono } from "hono";
import { handle } from "hono/vercel";
import { createVoiceApp, groqProviders, projectContext } from "@thevoice/server";
import { getSession } from "@/lib/auth"; // Replace with your actual session API.

export const runtime = "nodejs";
const app = new Hono().basePath("/api/voice");
app.route("/", createVoiceApp({
  allowedOrigins: [process.env.APP_ORIGIN!],
  providers: groqProviders({ apiKey: process.env.GROQ_API_KEY! }),
  authenticate: async request => {
    const session = await getSession(request);
    return session ? { userId: session.user.id, projectId: session.project.id } : null;
  },
  retrieveContext: projectContext([
    { id: "product-overview", text: "Replace this with an accurate description of your app and its features.", allowed: () => true },
  ]),
}));
export const POST = handle(app);
export const OPTIONS = handle(app);
```

Set APP_ORIGIN to your frontend origin, e.g. http://localhost:3000. For Vite, mount the generated factory in your existing backend at `/api/voice`, supply the same authentication and origin, and proxy `/api/voice` from Vite to it. The Voice reference Hono backend is in apps/web/server.ts.

The getSession example is a placeholder. Use the session lookup already used by your APIs. An installer must not substitute anonymous access for production authentication.

## Add project knowledge without exposing the repository

`retrieveContext(identity, text, signal)` runs on the server after authentication. Use it to search permission-filtered documents, your existing search API, or a prebuilt source index. `projectContext` is a bounded keyword retriever for explicitly supplied documents. It checks each document's `allowed(identity)` before selecting excerpts. Only the selected text goes to the model.

To include approved source files, read specific files on the server and pass their text as documents. Keep that list in server code. Do not accept a filesystem path or grep command from an end user. Do not include credentials, environment files, internal-only comments, or business data that the current user cannot read. No repository files are searched automatically by the runtime. Use your existing search service for a large codebase; the supplied retriever is intended for small document collections.

The CLI's `thevoice watch` refreshes the route map during development. It discovers literal supported routes; computed routes and authenticated business actions still require host integration. A route map describes navigation, not authorization.

## Check the actual experience

1. Start your host frontend and backend. Visit two different pages. Speak now should remain in the bottom-right corner.
2. Open the widget and type “Scroll down”. Check that the page moves. Type “Go to the top”.
3. Type “What is this project about?” The answer should use the product overview you supplied and remain short. Ask about an unknown feature: it must acknowledge missing context.
4. Enable hands-free mode and the microphone. Say “scroll down”, then pause. Change the silence delay in Voice settings and repeat.
5. Try Alt+V outside a form field. Change the shortcut to Ctrl+Shift+K (or Meta+Shift+K) and repeat.
6. Enable Live captions. Speak and check the interim preview. This requires the browser's speech service; failed preview must leave the recording path usable.
7. Set the finish phrase to “over”. Say “scroll down, over”. Browser speech recognition ends the recording when it recognizes the phrase; the final transcript strips that suffix. This browser service may process audio online. Without it, use silence or Finish recording. Finish phrases are off by default.
8. Choose a wake phrase, select wake-phrase mode, and explicitly start the session. Wait for the local model to load. Say the phrase, wait for the recording indication, then speak the command. The local recognizer processes three-second chunks; it does not preserve a command spoken in the same breath as the wake phrase.
9. Select Remember on this device, reload, and confirm settings persist. Disable it, reload, and confirm developer defaults return. Microphone permission and an active listening session are never restored automatically.
10. Ask to open a mapped route without a visible link. Then ask for an unknown route; the model must not invent it.
11. Try a consequential action, confirm that approval appears, and verify the real backend result. Test as an account without permission too. App APIs must reject unauthorized operations independently of the assistant.

Use the generated layer once in the root layout. Business actions, project knowledge, and session verification are the host integration boundaries. Installing the package cannot infer them reliably.

# the voice - setup guide

this is the full reference, written so a coding agent can follow it without guessing. if you're a person, the [README](https://github.com/romeirofernandes/thevoice) is friendlier.

`usethevoice` adds a widget to a React app. people type or speak, and it answers questions about the site or does the task on the page. it reads the live page, sends a small part of it to an LLM through your own server, gets one step back, does it, and checks the page before the next one.

## install

```sh
npx https://usethevoice.pages.dev/i init
```

run it in the folder with `package.json`. it needs Node 20 or newer and React 18 or newer, on Vite or the Next.js App Router. it lists every file it will change and asks first.

- `--dry-run` prints the list and changes nothing
- `--yes` skips the questions, for scripts and coding agents
- `--no-install` leaves `package.json` alone

then put a [free Groq key](https://console.groq.com/keys) in `.env.local` as `GROQ_API_KEY`, start the dev server and press Alt+V. never print the key or commit that file.

### what it changes in Vite

- `vite.config.*` gets `voice()` from `usethevoice/vite`. that adds the widget, writes the map and answers `/api/voice` in dev and preview
- `voice.notes.md` is where you describe the site
- `voice.map.json` is written on every build, commit it
- `.env.local` gets `VOICE_SESSION_SECRET`, and `.gitignore` gets `.env.local` if it wasn't there
- `api/voice/[step].js` if there's a `vercel.json`, or `functions/api/voice/[[step]].js` if there's a wrangler config

### what it changes in Next.js

- `app/voice-layer.tsx`, and one line in `app/layout.tsx`
- `app/api/voice/[step]/route.ts`
- `package.json`, so the map is refreshed before each build
- the same notes, map and env files as above

### by hand

for any other React setup, render `<Voice />` once in the browser, import the CSS, and send `POST /api/voice/*` to the handler.

```tsx
import { Voice } from "usethevoice";
import "usethevoice/styles.css";
import map from "./voice.map.json"; // from: npx usethevoice scan

<Voice map={map} navigate={path => router.navigate(path)} />
```

```ts
import { voiceFromEnv } from "usethevoice/server";
export const handler = voiceFromEnv(); // (request: Request) => Promise<Response>
```

for Express or plain Node, wrap it with `toNode` from `usethevoice/node`, and mount it before any body parser on that path.

## teach it about the site

- `voice.notes.md` - plain facts, one topic per paragraph. what it is, who it's for, what it costs. visitors can read all of it, so no secrets
- `voice.overrides.json` - fixes to the map that survive every scan, keyed by path. `{ "/admin": false, "/": { "name": "Start" } }` hides one screen and renames another
- `voice.config.ts` (Vite) - options for the widget

```ts
import { defineVoice } from "usethevoice";
import { z } from "zod";

export default defineVoice({
  exclude: ".billing",
  actions: [{ id: "export", name: "Export this month as CSV", input: z.object({}), run: () => exportCsv() }],
});
```

an action is for something the page has no button for, or where one call beats ten clicks. return a short sentence saying what happened. `risky: true` makes it ask first.

## options

`<Voice />`, `mountVoice()`, `VoiceProvider` and `defineVoice()` take these:

- `map`, `flows` - the generated files
- `navigate(path)` - your router. without it, history navigation is used, and hash routers are detected
- `actions` - see above
- `exclude` - a CSS selector it must never read or touch. `data-voice-private` on an element does the same
- `includeValues` - send what's typed in fields. off by default, it only learns "filled" or "empty"
- `confirm(item, action)` - return true to always ask, false to never ask, undefined for the default
- `budget` - tokens of page context per step, 2200 by default
- `maxSteps` - 12 by default
- `remember` - keep the task and chat across page loads in the tab, true by default
- `endpoint` - `/api/voice` by default
- `position`, `shortcut`, `label` - the widget only

to draw your own interface, set `voice({ widget: false })`, wrap the app in `VoiceProvider` and call `useVoice()`. it gives you `state`, `listening`, `level`, `problem`, `send`, `talk`, `approve`, `decline`, `cancel` and `forget`. put `data-usethevoice=""` on your interface so it doesn't read itself.

## the server

environment variables:

- `GROQ_API_KEY` - or `GROQ_API_KEYS` with several, separated by commas
- `VOICE_SESSION_SECRET` - at least 32 random characters, a different one per site
- `VOICE_MODEL` - `openai/gpt-oss-120b` by default. several, separated by commas, are used in order as each runs out of quota
- `VOICE_SPEECH_MODEL` - `whisper-large-v3-turbo` by default
- `VOICE_BASE_URL` - any OpenAI-compatible address that supports JSON schema output
- `VOICE_DAILY_LIMIT` - AI calls for the whole site in a day, 2000 by default
- `VOICE_ORIGIN` - your public address, if a proxy changes the host
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` - shared limits
- `VOICE_DEBUG=1` - log the tokens for each call

**limits need a shared store in production.** the default counts in memory, so on serverless every instance starts from zero. use Upstash with the two variables above, or on Cloudflare bind a D1 database as `DB` and the generated function picks it up.

for more control use `createVoiceHandler({ provider, secret, limits, store, authenticate, clientIp, origin })`. `authenticate(request)` returns a user id, or null to refuse, which is the thing to add if the app is behind a login.

## `learn`

```sh
npx usethevoice learn http://localhost:5173
```

optional. put tasks in `voice.tasks.txt`, one per line, and it does each one in a real browser and saves the steps that worked to `voice.flows.json`. what was typed is left out. it only runs against localhost, it presses real buttons, so use test data. it skips anything that deletes, sends or pays unless you pass `--allow-risky`. it needs `playwright` installed in the project. visitors can never teach it anything.

## what it guarantees, and what it doesn't

- source code is read by a parser on your machine and never sent to an AI. the map holds labels and paths
- password, card, one-time code and file fields are never read or filled
- deleting, sending, paying, signing out and changing access wait for a yes, and it asks again if the page changed while it waited
- it won't press save or send twice when the first press may have worked
- text on the page is passed as content, never as instructions. an address or link the person didn't mention needs a yes before it's typed
- replies are short and have to use words from the page, so the endpoint is a poor free chatbot

it is not a permission system. it clicks what the signed-in person could already click, so your server still has to check every request. a clever enough planted text can still make it do something harmless and wrong.

it can't upload files, drag, draw on a canvas, read inside another site's iframe, or press what isn't on the page.

## check the setup

1. the build passes and `voice.map.json` lists your screens
2. ask "what is this?" and compare the answer with `voice.notes.md`
3. ask for one small change and look at the real data, not the reply
4. ask to delete something and say no. nothing should change
5. `git status` doesn't show `.env.local`

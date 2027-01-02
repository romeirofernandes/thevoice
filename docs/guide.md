# the voice - docs

`usethevoice` puts one button in your web app. people type or speak, and it either answers a question about the site or does the task on the page for them.

this page is everything, written so a person or a coding agent can follow it without guessing. the [README](https://github.com/romeirofernandes/thevoice) is the short, friendlier one.

## how it works

nothing is trained and there's nothing to wire up per button. it uses your page the way a person would.

1. **when you build**, a parser on your machine reads your routes and components and writes `voice.map.json`, a plain list of your screens, headings and buttons. no AI sees your code
2. **when somebody asks for something**, the button reads the live page like a screen reader would - names, states, which row or dialog a button is in
3. it scores all of that, plus the map and your notes, against what they asked, and keeps what fits in about 2,200 tokens
4. that goes to one small route on **your** server, which adds your key and asks the LLM for one step
5. it does that step on the page, reads the page again to see what changed, and goes back to 2. after 12 steps it stops and says where it got to

so it works on day one without you describing anything. a few sentences in `voice.notes.md` make the answers a lot better though.

## where to run it

in the folder your website lives in, the one whose `package.json` has your framework in it. not the backend.

```sh
cd my-project/web
npx usethevoice init
```

if you're at the top of a repo with a few projects in it, run it there anyway. it looks for the app, up to three folders down, and tells you which one it picked. if there's more than one it asks. or just say it - `init web`.

you need Node 20 or newer. it lists every file it will change and asks first.

- `--dry-run` prints the list and changes nothing
- `--yes` skips the questions, for scripts and coding agents
- `--no-install` leaves the installing to you

then put a [free Groq key](https://console.groq.com/keys) in `.env.local` as `GROQ_API_KEY`, start the dev server, hold Alt+V and talk. never print the key or commit that file.

## which frameworks

set up for you by the command -

- **React** 18 or newer, on Vite
- **Next.js**, App Router
- **Vue** 3, on Vite
- **Svelte** 5, on Vite
- **SvelteKit**
- **Nuxt** 4

the button itself is made with React and lives in its own corner of the page. so in Vue, Svelte, SvelteKit and Nuxt the command also installs React next to your framework, and the whole thing adds around 93 kB gzipped for visitors. your own components stay as they are.

i went the furthest with React, Next.js and Vue, that's what the 50 test tasks ran on, in Atomic CRM, Umami and Vikunja. it got 49 of them right. for the other three i made a small app each, and checked that it installs, opens a screen, fills a field, presses a button and answers from the server.

**by hand, a few lines:** Astro, Remix, React Router's framework mode, TanStack Start, the Next.js pages folder, Express. see [by hand](#by-hand). i haven't tested each of those.

**not yet:** a plain HTML site with no build step, and native mobile apps.

## what it adds to your project

everywhere -

- `voice.notes.md` - you write what the site is
- `voice.map.json` - your screens and buttons. commit it, it's refreshed on every build
- `.env.local` gets `VOICE_SESSION_SECRET` (in Nuxt it's `.env`), and `.gitignore` gets that file if it wasn't there

**React, Vue and Svelte on Vite**

- `vite.config.*` gets one line, `voice()`. that adds the button, writes the map and answers `/api/voice` in dev and preview
- `api/voice/[step].js` if there's a `vercel.json`, or `functions/api/voice/[[step]].js` if there's a wrangler config

**Next.js**

- `app/voice-layer.tsx`, and one line in `app/layout.tsx`
- `app/api/voice/[step]/route.ts`
- `package.json`, so the map is refreshed before each build

**SvelteKit**

- `src/hooks.client.ts` for the button, and one line in `vite.config.*`
- `src/routes/api/voice/[step]/+server.ts`

**Nuxt**

- `app/plugins/voice.client.ts` for the button
- `server/api/voice/[step].post.ts`
- `package.json`, so the map is refreshed before each build

## what it looks like

a round button in the bottom right corner. press it and a small panel opens where people type or talk and watch each step get ticked off. from the keyboard, hold Alt+V (Option+V on a Mac) while you talk and let go to send, or tap it to start and tap it again to stop. it takes its colours and font from your app, so it looks different in each one.

![the assistant in Atomic CRM after adding a contact](/photos/crm.webp)
![the assistant in Umami after adding a link](/photos/umami.webp)
![the assistant in Vikunja after adding a task](/photos/vikunja.webp)

don't like it? [draw your own](#options).

## hands-free

holding a key is no good if using your hands is the hard part. so turn on `handsFree` and the panel gets a switch for it -

```tsx
<Voice map={map} handsFree />
```

say "hey voice", ask for what you want, and say "that's it" to send it. pauses never send anything, so you can stop and think. if you go quiet for 30 seconds it gives up and sends nothing. "never mind" drops it, "stop" stops a task that's running, and when it asks before deleting something you can just say yes or no. "okay" doesn't count as a yes here, because the microphone hears the whole room.

- **it's off until the visitor switches it on.** the first time takes one click, because the browser asks about the microphone. after that it's remembered on that browser
- **the waiting happens on their device.** the browser's own speech recognition listens for the phrase, and we only use it where it runs without a server. once they say "that's it", the recording of that request goes to Whisper like any other. it can start with the sentence that had "hey voice" in it
- **it needs a recent Chrome, Edge or Firefox (161 or newer) on a computer.** browsers built on those work too. everywhere else the switch isn't shown, and the button works like before. the browser may ask to download something the first time, around 140 MB in Firefox. say yes, it only does that once
- **Bluetooth earbuds can trip up Firefox.** if it says it hasn't heard a word, pick your computer's own microphone
- **yes, no, stop and never mind are English only** for now. the two phrases can be anything

```tsx
<Voice map={map} handsFree={{ start: ["hey acme", "okay acme"], end: "send it", language: "en-IN" }} />
```

it stops listening when the tab isn't in front, and there's a green dot on the button whenever it's on.

## let a coding agent do it

```sh
npx usethevoice skill
```

that writes a skill to `.agents/skills/usethevoice`, and to `.claude/skills` too if you use Claude Code. then ask your agent to add The Voice. it's also [here to read](/skill.md), and this whole page is at [/llms-full.txt](/llms-full.txt).

## by hand

two parts. the button runs in the browser, and one POST route runs on your server.

in a React app, render it once -

```tsx
import { Voice } from "usethevoice";
import "usethevoice/styles.css";
import map from "./voice.map.json"; // from: npx usethevoice scan

<Voice map={map} navigate={path => router.navigate(path)} />
```

anywhere else, call this once in browser code. install `react` and `react-dom` too.

```ts
import { mountVoice } from "usethevoice";
import "usethevoice/styles.css";
import map from "./voice.map.json";

mountVoice({ map });
```

then send `POST /api/voice/*` to the handler -

```ts
import { voiceFromEnv } from "usethevoice/server";
export const handler = voiceFromEnv(); // (request: Request) => Promise<Response>
```

for Express or plain Node, wrap it with `toNode` from `usethevoice/node`, and mount it before any body parser on that path.

## teach it about the site

- `voice.notes.md` - plain facts, one topic per paragraph. what it is, who it's for, what it costs. visitors can read all of it, so no secrets
- `voice.overrides.json` - fixes to the map that survive every scan, keyed by path. `{ "/admin": false, "/": { "name": "Start" } }` hides one screen and renames another
- `voice.config.ts` (React, Vue or Svelte on Vite) - options for the button. in the others, pass the same options to `<Voice />` or `mountVoice()`

```ts
import { defineVoice } from "usethevoice";
import { z } from "zod";

export default defineVoice({
  exclude: ".billing",
  actions: [{ id: "export", name: "Export this month as CSV", input: z.object({}), run: () => exportCsv() }],
});
```

an action is for something the page has no button for, or where one call beats ten clicks. return a short sentence saying what happened. `risky: true` makes it ask first.

don't want to write them from scratch?

```sh
npx usethevoice actions
```

that looks for functions you already have that call your own API, like `createInvoice`, and writes drafts to `voice.actions.ts`. nothing uses that file until you import it and pass the list as `actions`, so go through it first and delete most of it. it skips database code on purpose, because calling that directly would go around your own checks. if your API calls live inside your components it won't find any, and that's fine, it just uses the page. add `--dry-run` to only see the list.

## options

`<Voice />`, `mountVoice()`, `VoiceProvider` and `defineVoice()` take these:

- `map`, `flows` - the generated files
- `navigate(path)` - your router. without it, history navigation is used, and hash routers are detected
- `actions` - see above
- `exclude` - a CSS selector it must never read or touch. `data-voice-private` on an element does the same
- `includeValues` - send what's typed in fields. off by default, it only learns "filled" or "empty"
- `confirm(item, action)` - return true to always ask, false to never ask, undefined for the default
- `hideContacts` - swap emails, phone numbers, card numbers and keys for stand-ins before anything is sent. on by default
- `onActivity(activity)` - gets each request once it's over, in the browser. see [the record](#the-record)
- `budget` - tokens of page context per step, 2200 by default
- `maxSteps` - 12 by default
- `remember` - keep the task and chat across page loads in the tab, true by default
- `handsFree` - lets people start by voice. `true`, or your own phrases. off by default, see [hands-free](#hands-free)
- `endpoint` - `/api/voice` by default
- `position`, `shortcut`, `label` - the widget only. `shortcut` is the letter that goes with Alt, `"v"` by default, and `false` turns it off

to draw your own interface in a React app, set `voice({ widget: false })`, wrap the app in `VoiceProvider` and call `useVoice()`. it gives you `state`, `listening`, `level`, `problem`, `send`, `talk`, `hold`, `holding`, `approve`, `decline`, `cancel`, `forget` and `handsFree`. call `useTalkKey(voice)` too if you want Alt+V. put `data-usethevoice=""` on your interface so it doesn't read itself.

## the server

environment variables:

- `GROQ_API_KEY` - or `GROQ_API_KEYS` with several, separated by commas
- `VOICE_SESSION_SECRET` - at least 32 random characters, a different one per site
- `VOICE_MODEL` - `qwen/qwen3.8-27b` by default. several, separated by commas, are used in order as each runs out of quota
- `VOICE_SPEECH_MODEL` - `whisper-large-v3-turbo` by default
- `VOICE_BASE_URL` - any OpenAI-compatible address that supports JSON schema output
- `VOICE_DAILY_LIMIT` - AI calls for the whole site in a day, typing and talking together, 2000 by default
- `VOICE_ORIGIN` - your public address, if a proxy changes the host
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` - shared limits
- `VOICE_ACTIVITY=off` - keep no record of what people asked it to do
- `VOICE_DEBUG=1` - log the tokens for each call

**limits need a shared store in production.** the default counts in memory, so on serverless every instance starts from zero. use Upstash with the two variables above, or on Cloudflare bind a D1 database as `DB` and the generated function picks it up.

**each visitor's limit needs their address too.** without it, clearing cookies starts them from zero, and only the limit for the whole site holds. it's found for you on Vercel, Cloudflare and Fly. anywhere else, pass `clientIp`, and use a header your host sets itself, not one a visitor can send.

```ts
voiceFromEnv(process.env, { clientIp: request => request.headers.get("x-your-hosts-header") });
```

for more control use `createVoiceHandler({ provider, secret, limits, store, authenticate, clientIp, origin })`. `authenticate(request)` returns a user id, or null to refuse, which is the thing to add if the app is behind a login.

## the record

when it does something wrong you'll want to know what it pressed. so after every request your server gets what was asked, each step and whether it worked, what it asked first and what the person said, and how it ended.

- by default it's one line in your server's log, starting with `usethevoice:activity`
- with Upstash set up it's the last 1000, in a list called `voice:activity`
- on Cloudflare with `DB` bound it's a table called `voice_activity`, kept for 30 days
- or pass your own `onActivity(record)` to `voiceFromEnv(process.env, { onActivity })`

emails, phone numbers and card numbers are taken out, but names and whatever else people type are not, so mention it in your privacy policy or turn it off with `VOICE_ACTIVITY=off`. it comes from the visitor's browser, so it's good for finding bugs and no good as proof of who did what.

## `learn`

```sh
npx usethevoice learn http://localhost:5173
```

optional. put tasks in `voice.tasks.txt`, one per line, and it does each one in a real browser and saves the steps that worked to `voice.flows.json`. what was typed is left out. it only runs against localhost, it presses real buttons, so use test data. it skips anything that deletes, sends or pays unless you pass `--allow-risky`. it needs `playwright` installed in the project. visitors can never teach it anything.

## what it guarantees, and what it doesn't

- source code is read by a parser on your machine and never sent to an AI. the map holds labels and paths
- password, card, one-time code and file fields are never read or filled
- deleting, sending, paying, approving, signing out and changing access wait for a yes, in about a dozen languages, and it asks again if the page changed while it waited. "yes, but the other one" is not a yes
- a button it doesn't recognise waits for a yes too, unless the person asked for it by name. the model can add a question but it can't remove one
- emails, phone numbers, card numbers and keys on the page are swapped for stand-ins before anything is sent, and put back in the browser
- it won't press save or send twice when the first press may have worked
- text on the page is passed as content, never as instructions. an address or link the person didn't mention needs a yes before it's typed
- replies are short and have to use words from the page, so the endpoint is a poor free chatbot

**names are still sent.** it has to read "Sarah Chen" to press the button next to Sarah Chen. so if a page has things that can't leave your app, like health or bank details, put `data-voice-private` on it, or point `VOICE_BASE_URL` at a model you run yourself. what people say out loud goes to the speech model as it is.

it is not a permission system. it clicks what the signed-in person could already click, so your server still has to check every request. a clever enough planted text can still make it do something harmless and wrong.

it can't upload files, drag, draw on a canvas, read inside an iframe or a web component, or press what isn't on the page.

## check the setup

1. the build passes and `voice.map.json` lists your screens
2. ask "what is this?" and compare the answer with `voice.notes.md`
3. ask for one small change and look at the real data, not the reply
4. ask to delete something and say no. nothing should change
5. `git status` doesn't show `.env.local`

## questions people ask

### do i run it in the frontend or the root?

the frontend, next to its `package.json`. running it at the root of a repo works too, it finds the app and sets it up there.

### does it work with Vue, Svelte, SvelteKit or Nuxt?

yes, the same command sets them up. it installs React next to them because the button is made with it.

### does an AI read my source code?

no. a parser on your own machine reads it and writes a file with screen names, paths and button labels, and you can open and edit that file.

### what does it cost?

the package is free and MIT. it runs on your own Groq key, which has a free tier. you only pay Groq if you go past that.

### can i use OpenAI or another model?

yes, any address that speaks the OpenAI format and supports JSON schema output. set `VOICE_BASE_URL` and `VOICE_MODEL`.

### can somebody use my key as a free chatbot?

they can try. it only talks about the site it's on, replies are short and have to use words from the page, and there are limits per visitor and per day.

### how is it different from a chat widget?

a chat widget tells you where to click. this one does the clicking, checks the page to see if it worked, and asks before anything that can't be undone.

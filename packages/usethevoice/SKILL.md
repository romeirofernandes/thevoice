---
name: usethevoice
description: Add The Voice (the usethevoice package) to a web app, so people can ask what the site is or tell it what to do by typing or talking. Use when someone asks to add a voice assistant, a "talk to this app" button, usethevoice, or to fix, extend or deploy one that's already there. Works with React, Vue and Svelte on Vite, Next.js App Router, SvelteKit and Nuxt.
---

# The Voice

One command adds a button. People ask it a question about the site, or tell it what they want done, and it clicks and types on the page for them. It sends a small part of the live page to an LLM through the app's own server, one step at a time.

## Set it up

1. Find the frontend. It's the folder whose `package.json` lists `next`, `nuxt`, `@sveltejs/kit` or `vite`. In a monorepo that is not the root, and it is never the backend.
2. See what it would change. This writes nothing:

   ```sh
   cd <frontend folder>
   npx usethevoice init --dry-run
   ```

3. Run it for real with `init --yes`. If it stops with an error, do what the error says. Don't work around it by editing its generated files.
4. Ask the person for a free Groq key from https://console.groq.com/keys. They put it in `.env.local` (`.env` for Nuxt) as `GROQ_API_KEY`. Never print it, commit it, or give it a public prefix like `VITE_` or `NEXT_PUBLIC_`.
5. Write `voice.notes.md`: what the site is, who it's for, what it costs. Plain facts, one topic per paragraph. Take them from the README or the landing page. Don't invent any, and leave out anything private, because visitors can read all of it.
6. Run the build, then look at `voice.map.json`. The main screens should be listed. Fix names or hide screens in `voice.overrides.json`, not in the map.

## Check it

Start the app and try these. Don't say it works until you've seen them work.

- Ask "what is this?" and compare the answer with `voice.notes.md`.
- Ask for one small change, then look at the app's data, not at the reply.
- Ask it to delete something and answer no. Nothing should change.
- `git status` must not show the env file.

## Extend it

- **Something the page has no button for:** add an action. In Vite apps, put it in `voice.config.ts`. Elsewhere, pass `actions` to `<Voice />` or `mountVoice()`. Return a short sentence that says what happened. Add `risky: true` if it can't be undone.
- **Actions from code that's already there:** `npx usethevoice actions` drafts them into `voice.actions.ts`. Show the person the list and keep only what they'd ask for. Import what's left and pass it as `actions`.
- **Something it must never see:** put `data-voice-private` on the element, or pass `exclude` with a CSS selector.
- **Hands-free:** add `handsFree` to `<Voice />`, `mountVoice()` or `voice.config.ts`. People switch it on themselves, then say "hey voice" to start and "that's it" to send. Recent Chrome, Edge or Firefox on a computer only.
- **Your own design:** `voice({ widget: false })`, wrap the app in `VoiceProvider`, and use `useVoice()`. Add `useTalkKey(voice)` for the Alt+V key. React only.

## Deploy it

Set `GROQ_API_KEY` and `VOICE_SESSION_SECRET` (32 or more random characters) on the host. On serverless, add a shared store or the daily limit won't hold: Upstash with `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, or a D1 database bound as `DB` on Cloudflare.

Each request leaves a record on the server: what was asked and what was pressed. Tell the person, since it can hold names. `VOICE_ACTIVITY=off` stops it.

It isn't a permission system. It can press whatever the signed-in person can press, so the app's server still has to check every request.

Every option and the manual setup: https://usethevoice.pages.dev/llms-full.txt

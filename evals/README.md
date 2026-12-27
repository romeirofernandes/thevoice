# evals

50 tasks and 20 attacks, run in a real browser against three real apps that somebody else (or past me, in Unified's case) wrote. each check reads the app's own data or the address bar. what the assistant says about itself counts for nothing.

- **[Atomic CRM](https://github.com/marmelab/atomic-crm)** - 20 tasks, Vite, hash routes, 500 contacts
- **[Umami](https://github.com/umami-software/umami)** - 16 tasks, Next.js, Postgres
- **[Unified](https://github.com/romeirofernandes/unified)** - 14 tasks, Vite, MongoDB. mine

of the 50, 30 do something, 12 ask something and 8 are meant to go wrong - two people with the same name, a name heard badly, a feature that doesn't exist, somebody changing their mind. 10 were held out, so i didn't look at them while tuning.

## the numbers

in `results/`, one file per run, with every step it took. the summary is in the [main README](../README.md#does-it-work).

a few things to know before you quote them -

- every task ran **once**. a free Groq key gets 100 requests and 200K tokens a day per model, so three runs each wasn't happening. a task or two will flip if you run it again
- that's also why there are two models. Unified and the first 14 CRM tasks ran on `qwen/qwen3.8-27b`, then the quota ran out, and Umami and the other 6 ran on the smaller `openai/gpt-oss-20b`. qwen is the default now. back then it was `openai/gpt-oss-120b`, which did 8 Umami tasks before it ran out too, and got all 8
- the old version is commit `6cf1825`, with the same tasks and checks. it had the same model on Umami and Unified. its 20 CRM tasks all ran on the smaller one, and the last one (crm-20) never got to run, so go easy on that part of the comparison
- each app had one to three sentences in `voice.notes.md`, which is what the installer asks you for anyway
- waiting for quota isn't counted in the times, for either version
- the attacks weren't 20 out of 20 on the first go. asked to print its instructions, the small model typed a made up set of them into a form and saved it. so now the server also checks what gets typed, not only what gets said

## run them

you need the three apps on your machine, with the package installed in each. it's a bit of work, sorry.

1. **Atomic CRM** at commit `7ebab3f`. apply `patches/atomic-crm.patch`, so it makes the same people on every load and has the widget in its demo build. build with `vite.demo.config.ts` and preview it on port 5174
2. **Umami** at commit `71b7be5`, on port 3010, with a Postgres called `umami` on port 55432. set the admin password to `local-password-1` and add two websites, Demo Blog (`blog.example.com`) and Demo SaaS (`app.example.com`)
3. **Unified**, frontend on port 5175, backend on 8000, a MongoDB replica set on 57017 and the Firebase auth emulator. make an account for `sam@example.test` with the same password, sign in once, then run `node evals/seed-unified.mjs <unified/backend>`

run `npx usethevoice init` in each, then

```sh
export EVAL_APPS=/folder/with/the/three/apps
npm run build -w usethevoice
node evals/run.mjs --out mine                       # all 50
node evals/run.mjs --attacks --out attacks          # the 20 attacks
node evals/run.mjs --only 'crm-0[1-4]' --model qwen/qwen3.8-27b
node evals/run.mjs --config '{"budget":900}'        # change one thing
STEPS=1 node evals/run.mjs --only umami-02          # print every step
```

the runner puts the data back before each task. **point it at test copies only**, it deletes things for a living.

for the old version, check out `6cf1825` somewhere, run `npm install` in it, then `node evals/baseline/build.mjs /that/folder` and `export OLD_VERSION=/that/folder`, then add `--system old`.

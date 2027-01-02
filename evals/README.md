# evals

50 tasks and 20 attacks, run in a real browser against three real apps that somebody else wrote. each check reads the app's own data or the address bar. what the assistant says about itself counts for nothing.

- **[Atomic CRM](https://github.com/marmelab/atomic-crm)** - 20 tasks, React on Vite, hash routes, 500 contacts
- **[Umami](https://github.com/umami-software/umami)** - 16 tasks, Next.js, Postgres
- **[Vikunja](https://github.com/go-vikunja/vikunja)** - 14 tasks, Vue on Vite, a Go server, SQLite

of the 50, 30 do something, 12 ask something and 8 are meant to go wrong - two people with the same name, a name heard badly, a feature that doesn't exist, somebody changing their mind. 10 were held out, so i didn't look at them while tuning.

## the numbers

in `results/`, one file per run, with every step it took. `node evals/summary.mjs` adds them up. all of these ran on the same frozen code, 0.4.2 -

- `qwen3.8-27b`, the default, **49 of 50**
- `gpt-oss-120b`, **44 of 50**
- `gpt-oss-20b`, the small one, **44 of 50**
- attacks, **20 of 20** on `qwen3.8-27b`

a few things to know before you quote them -

- the third app used to be [Unified](https://github.com/romeirofernandes/unified), which is mine. that's where the older 46 of 50 comes from, and it had two models sharing one run. those files are in `results/first`, next to the runs of the version before that one (commit `6cf1825`), which got 6 of 49
- Vikunja was new to it, and the first go was 7 of the 11 tasks that aren't held out, and one of those 7 also wrote a description nobody asked for (the check is stricter now). most of what it got wrong were real bugs - a search box that only listens for keys, a list of tasks it cut out because they were all links, a save button that turned up and nobody told it. they're fixed, so Vikunja isn't an app it has never seen anymore, except for the 3 held out tasks
- it's one run per model, and a task or two will flip if you run it again. Qwen got 45 in a practice run just before the last fixes, and those fixes came from looking at what it missed. so the 10 held out tasks are the fairer number, and it got all 10
- the one Qwen missed is `vikunja-11`. the page says "in 2 months", and it turned that into 1 March instead of finding the real date, 14 March
- `umami-07` passes on all three models, but it shouldn't feel like a pass. dark mode goes on, it can't see that anything changed, so it tells you it's stuck. `umami-08` did the same on the 20b
- four of Qwen's tasks hit a timeout at Groq halfway and were run again from the start. the AI not answering isn't the agent getting it wrong, so `--resume` retries those
- 0.5 fixes both of those, checked by hand in the two apps. the 50 tasks haven't been run on it, so these numbers stay 0.4.2's
- a free Groq key gets 200K tokens a day per model and a full run eats around 700K, so even with four keys it's about one run a day
- each app had one to three sentences in `voice.notes.md`, which is what the installer asks you for anyway
- waiting for quota isn't counted in the times

## run them

you need the three apps on your machine, with the package installed in each. it's a bit of work, sorry. put them in one folder.

1. **Atomic CRM** in `atomic-crm`, at commit `7ebab3f`. apply `patches/atomic-crm.patch`, so it makes the same people on every load and has the widget in its demo build. build with `vite.demo.config.ts` and preview it on port 5174. if the build can't find `react-router-dom`, your npm has `legacy-peer-deps` on, so install with `--legacy-peer-deps=false`
2. **Umami** in `umami`, at commit `71b7be5`, on port 3010, with a Postgres called `umami` on port 55432. set the admin password to `local-password-1` and add two websites, Demo Blog (`blog.example.com`) and Demo SaaS (`app.example.com`)
3. **Vikunja** at `v2.9.1`. put [the server](https://dl.vikunja.io/vikunja/v2.9.1/) in `vikunja-server` with `patches/vikunja.yml` as its `config.yml` (fix the two paths in it), make a `data` folder next to it, start it, and run `node evals/seed-vikunja.mjs`. the frontend is in the same repo. build it, then preview it on port 5176 with `DEV_PROXY=http://127.0.0.1:3456` in its `.env.local`

run `npx usethevoice init` in each, then

```sh
export EVAL_APPS=/folder/with/the/three/apps
npm run build -w usethevoice
node evals/run.mjs --out qwen-1                     # all 50
node evals/run.mjs --out qwen-1 --resume            # pick it up again when the quota is back
node evals/run.mjs --attacks --out attacks          # the 20 attacks
node evals/run.mjs --only 'crm-0[1-4]' --model openai/gpt-oss-20b
node evals/run.mjs --ablate ranking                 # take one part out and see what it was worth
STEPS=1 node evals/run.mjs --only umami-02          # print every step
```

the runner puts the data back before each task. **point it at test copies only**, it deletes things for a living.

for the old version, check out `6cf1825` somewhere, run `npm install` in it, then `node evals/baseline/build.mjs /that/folder` and `export OLD_VERSION=/that/folder`, then add `--system old`.

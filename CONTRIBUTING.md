# contributing

you're welcome to send a change, big or small. fixing a typo counts, and so does "i asked it to do X on my site and it did Y".

## get it running

you need Node 22 or newer.

```sh
git clone https://github.com/romeirofernandes/thevoice.git
cd thevoice
npm install
npm test        # unit tests, no key needed
```

to use it for real, get a [free Groq key](https://console.groq.com/keys), put it in `apps/web/.env.local` as `GROQ_API_KEY=...`, then

```sh
npm run dev     # the site on http://localhost:5180, with the real thing on it
```

never commit that file, git already ignores it.

## find your way around

```text
packages/usethevoice   the npm package. this is where most changes go
apps/web               the landing page and the docs page
evals                  50 tasks and 20 attacks, run on three real apps
docs                   how all of it works, and why
```

read [docs/how-it-works.md](docs/how-it-works.md) first, it's short and has diagrams. [docs/roadmap.md](docs/roadmap.md) has things that need doing, and the small ones are at the top.

## before you open a pull request

- for anything bigger than a fix, open an issue first, so you don't build something that won't get merged
- one change per pull request
- fixing a bug? add a test that fails without your fix
- run this, it's the same thing GitHub will run

```sh
npm run check           # format, types, unit tests and the build
npm run test:browser    # the site in Chrome and Safari's engine
```

the first time, `test:browser` needs browsers: `npx playwright install chromium webkit`.

if you change what the model sees or how it decides (`context.ts`, `agent.ts`, `prompt.ts`), say in the pull request what you asked it and what it did, before and after. the full [evals](evals) are a pain to set up, so nobody expects you to run them.

## a few rules

- `core/` has no DOM and no network in it. that's what keeps it easy to test
- the model never gets the last word on anything risky. it can add a question, never remove one
- nothing new gets sent to the AI without a very good reason, and never somebody's source code
- write for the person using it. short, plain sentences, no jargon in anything on screen
- think twice before adding a dependency, the button loads on other people's sites

## bugs

open an issue with what you asked it, what it did, and what you expected. the steps it shows in the panel help a lot.

found a security problem? don't put the details in a public issue. open one that only says you found something, and i'll get back to you with a private way to send it.

by sending a change you agree that it goes out under the [MIT license](LICENSE), same as everything else here.

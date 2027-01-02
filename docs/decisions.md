# decisions

what was picked, what else was on the table, and what each pick costs. the cost part matters the most. if a decision has no downside, you probably haven't found it yet.

## one step at a time, not a full plan

**the other option:** ask the AI once for the whole list of steps, then run them all. it's one call, so it's cheaper and faster.

**why not:** the first version did exactly that and got 6 of 49 tasks right. the plan is made before anything is clicked, so it's guessing what page 3 looks like. one surprise and the rest is useless.

**what it costs:** more calls. a usual task takes 4, and about 7 seconds. to win some of that back, all the fields of one form get filled in a single step, and "scroll down" never calls the AI at all.

## read the page as text, not a screenshot

**the other option:** send a picture and let a vision model say where to click.

**why not:** pictures cost more tokens and are slower, and the model has to guess coordinates. the page already knows that something is a button called "Save", the same way a screen reader does. so ask the page.

**what it costs:** it can't see a canvas, a chart or a drawing. and if a button has no name at all, only an icon, it has to guess from the icon's class. sites that work badly with screen readers work badly here too.

## a map made at build time

**the other options:** nothing at all, a crawler that clicks through the live site, or sending the source code to an AI to describe it.

**why this one:** with nothing, it can't know that Settings has a theme switch until it goes there. a crawler needs a login and presses real buttons. sending people's source code to an AI is a hard no for a lot of teams. a parser is free, runs in seconds on your own machine, and gives you a file you can read and fix.

**what it costs:** a parser for every router. React Router, Next, SvelteKit, Nuxt, react-admin and more each do it differently, so [`scan.ts`](../packages/usethevoice/src/cli/scan.ts) is one of the harder files in here. when it misses a screen, things still work from the live page, only less directly.

## word matching, not embeddings

**the other option:** embeddings and a vector database, which is what most people reach for.

**why not:** the page changes after every click, and it's a few hundred short labels. there's nothing worth indexing. word matching is instant, runs in the browser, and you can see why something was picked.

**what it costs:** meaning. it knows "delete" and "remove" are the same only because somebody wrote that down.

## run it in the browser, not on a server

**the other option:** drive a browser on a server, with something like Playwright.

**why not:** the person is already signed in, on the page, looking at it. in their browser it can do what they can do, and they see it happen. a server browser needs their login and somewhere to run.

**what it costs:** a full page load wipes everything, so the task is saved in the tab and picked up again after. and it can't leave your site.

## JSON in a fixed shape, not built-in tool calling

**the other option:** the provider's own tool calling, with one tool per action.

**why not:** every step here is exactly one decision, so one shape covers all of it. it's the same for each model that supports JSON schemas, and it's easy to check. every reply goes through [zod](https://zod.dev), and if it's broken we ask once more.

**what it costs:** not every model sticks to the shape strictly. gpt-oss can be forced to, Qwen can't, so the check and the retry are really needed.

## Groq, and a small open model

**the other option:** a bigger model from one of the big companies.

**why Groq:** it's fast, it has a free tier, and a slow assistant feels broken when you're talking to it. Whisper runs there as well, so one key covers both.

**what it costs:** a small model needs more help. that's why there's a check after each step, a nudge when it asks too early, and a stop when it goes in circles. and the free limit is tight. `VOICE_BASE_URL` lets you point it at any other OpenAI-style address.

## ask when unsure, not a list of bad words

**the other option:** block a list of dangerous words, and let everything else through.

**why not:** that was the first go, and it pressed a French delete button. you can't list every dangerous word in every language, but you can list the common calm ones.

**what it costs:** some extra questions. "Duplicate" isn't risky, but it'll ask if you didn't say that word.

## test on real apps, and check the data

**the other option:** a few demos on a page made for it, or asking another AI to score the result.

**why not:** a page you built yourself always works. so it's 50 tasks on 3 real apps, and all three were built by strangers. the check reads the app's own database, because the assistant saying "done!" proves nothing. 10 tasks were kept aside and not looked at while tuning, so the score isn't only for things it was tuned on.

**what it costs:** it's a pain to set up, and slow to run. each task has only run once per model so far. it got 49 of 50 on Qwen and 44 on each backup, so read it as "roughly nine in ten".

## a wake phrase, but only if you ask for it

**the other option:** none at all, which is how it was until 0.5. the microphone has to stay on for it, and i didn't like that.

**why it changed:** holding a key shuts out the people who'd get the most out of this, the ones who can't easily use their hands. so "hey voice" is there now. it's off until you switch it on, and the listening happens in the browser, on your device. if a browser can only do it by sending sound to a server, we don't offer it.

**why "that's it" and not a pause:** people stop to think in the middle of a sentence. a pause can't tell you if they're done.

**why it still uses Whisper:** the browser is good at catching two known phrases and bad at everything else. in one test it wrote "remove the bat" when it was told "remove the bath". so it only listens for the phrases, and Whisper writes down the request.

**what it costs:** it only works on a computer, in a recent Chrome, Edge or Firefox, and the first time still takes one click.

# roadmap

where it's weak, and what would fix it. nothing in here is promised, it's a list to pick from.

## how good is it right now

good enough to use on your own app, not something i'd put on a bank.

**strong:** the loop, the check after every step, and asking before risky things. it works on apps it has never seen, and the tests look at real data.

**weak:** the score comes from one run per task on each of three free models. big pages in other languages get picked badly. and it can't always tell that something worked. it turns dark mode on in Umami, sees nothing change, and says it's stuck.

## small ones, good to start with

- **more synonyms.** "get rid of" doesn't mean "delete" yet. they're in [`text.ts`](../packages/usethevoice/src/core/text.ts), and a test takes two lines
- **calm words in your language.** if it asks before harmless buttons in your language, add the words to the list in [`safety.ts`](../packages/usethevoice/src/core/safety.ts)
- **setup for Astro and React Router's framework mode.** both work by hand today. see [`init.ts`](../packages/usethevoice/src/cli/init.ts)
- **a warning in the server log** when it runs in production with limits counted in memory, or without knowing the visitor's address. right now you only find out from the docs
- **count retries.** when the model sends back broken JSON we ask again, but the daily limit only counts one call

## medium

**say "this was the last step".** right now, after the last press, there's one more call just so the model can say "finished". if it could mark a step as the last one, and our own check says it worked, that call isn't needed. a usual task takes 4 calls, so that's about a quarter of the wait gone.

**notice when it's going in circles.** the smaller models sometimes press Edit, go back, press Edit again, until the steps run out. every press "worked", so nothing stops it. the agent should see that it has been on both screens already and try something it hasn't.

**notice colour changes.** it reads words and states, so when a button only changes how the page looks, it thinks nothing happened. checking the theme on `<html>` before and after would fix dark mode at least.

**find the real date.** a page that says "in 2 months" often has the exact day in a tooltip. it should read that instead of counting from today, which is the one task Qwen got wrong.

**put step results in the box too.** page text goes in a marked block that the model knows not to obey. but the "what changed" lines can hold page text as well, like the name of a button that appeared, and those sit outside the block. it needs new attack tests along with the fix.

**check answers on the server's side.** the server checks that a reply uses words from the page, but it's the browser that says what's on the page. someone calling it by hand can send any page they like. checking against `voice.map.json` on the server would be harder to fool.

**shadow DOM.** buttons inside web components aren't seen at all.

**split up `host.ts`.** it reads the page and presses things, all in one long function. two files would be easier to work on. it has tests now, so it's safer to try.

## big

**proper numbers.** every task three times, on one paid model, then again with one part taken out each time. that shows what each part is worth. everything else on this page is a guess until this is done, so if you only do one thing, do this.

**evals anybody can run.** today you need three apps, two databases and an afternoon. one small app in this repo, with 15 tasks and saved model replies, could run on every pull request.

**matching by meaning.** for "get rid of" and for other languages. a small embedding model in the browser is one way, asking the big model for search words first is another. try it only once there are proper numbers, or there's no way to know if it helped.

**a lighter button.** it brings React along, which is about 93 kB more in Vue and Svelte apps.

## not planned

- a wake phrase, the microphone would have to stay on
- a hosted version with accounts. the first version had one, and you don't need it to use this
- learning from visitors on its own. one bad visitor could teach it bad things

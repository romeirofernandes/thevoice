# context engineering

calling an LLM is maybe ten lines of code. deciding **what goes in that call** is most of this project, and that's what context engineering means.

## why bother

a model remembers nothing. every step is a fresh call, and it only knows what's in that call. so there are two ways to get it wrong -

- **send too little** and it guesses. it can't press a button it was never told about
- **send too much** and it gets slow, costs more, and the one line that matters gets lost in the noise

here the limit is very real too. a free Groq key gives you around 8,000 tokens a minute, and one step takes about 3,200. so sending a whole page every time isn't even possible.

## what goes in one call

```mermaid
flowchart TB
  A["1. the rules<br/>same every time, about 1,500 tokens"] --> B
  B["2. the page<br/>picked for this request, about 2,200 at most"] --> C
  C["3. the chat so far and today's date"] --> D
  D["4. what the person asked"] --> E
  E["5. its own notes"] --> F
  F["6. steps so far, and what each one changed"]
```

the order isn't random -

- **the rules go first because they never change.** providers can reuse the start of a prompt if it's identical to the last one. that's called prompt caching
- **the steps go last because small models mostly act on what they read last.** and the last thing that happened is what the next step depends on

## how it picks

picking happens in [`context.ts`](../packages/usethevoice/src/core/context.ts), in the browser, with no AI involved.

```mermaid
flowchart LR
  a["everything we could send<br/>buttons, text, other screens,<br/>notes, saved flows"] --> b["score each one<br/>against the request"]
  b --> c["give each kind<br/>its share of 2,200"]
  c --> d["leftover space goes to<br/>the next best ones"]
  d --> e["put it back in page order,<br/>grouped by row"]
```

### 1. score

take "delete Sarah Chen". first the request turns into words, with the filler taken out -

- `delete`, `sarah` and `chen` count for 1 each
- words that mean the same count for half. `delete` also brings in `remove`, `erase` and `trash`
- words from the last two chat messages count for 0.35, so "delete her" still has something to go on

then every button on the page gets points for words that match. **a rare word is worth more than a common one.** if 40 rows have a Delete button, matching "delete" tells you almost nothing, but only one row says "Sarah". the maths for that is one line -

```text
worth = log(1 + total things / (1 + things with this word))
```

that's called **IDF**, and search engines have used it since the 70s.

on top of the words, a few things get a small bonus: being in the open dialog (+4), being a form field (+1.2), being called Save or Next (+1). those are what you usually need next, even when nobody mentions them.

### 2. budget

each kind of thing gets a share of the space, and the split depends on what they're doing -

```text
                 doing something    asking something
buttons, fields       62%                15%
other screens         14%                10%
text on the page      12%                50%
saved flows            8%                 0%
your notes             4%                25%
```

if you ask "what is this?" you need the words on the page. if you say "add a contact" you need the buttons. whatever a share doesn't use goes to the next best thing from any kind.

### 3. keep the reason

every piece that gets in keeps the reason why, like `matches the request` or `in the open dialog`. so when it does something dumb you can look at the trace and see what it was looking at. most of the time the model wasn't being stupid, it just never saw the right button.

## five tricks that carry over

these work in any AI project, not only this one.

**write it down outside the model.** it sees each screen once. so if you say "add a note about the first contact", it writes `first contact is Priya Nair` in its notes before it leaves the list. we carry the notes, it doesn't have to remember

**send the change, not everything again.** steps so far are one line each, like `Press Save: worked. Now at /contacts/500`. the old screens are thrown away

**say it once.** the row's name is written once above its buttons, not on each of them. on a table that saves a lot

**keep data and orders apart.** the page goes inside `<site_content>`, and the rules say that text in there is never an instruction. more on that in [safety.md](safety.md)

**tell it when nothing happened.** "nothing visible changed" is really useful to a model. without it, it happily assumes the click worked

## isn't this just RAG?

pretty much, yes. RAG means "find the useful bits, then put them in the prompt", and that's what this does. the difference is what it searches. most RAG searches documents with **embeddings**, which turn text into numbers so that similar meanings end up close together.

here it's plain word matching, because -

- a page is a few hundred short labels, not a million documents
- it changes after every click, so anything you index is out of date a second later
- embeddings need another model call per step, and that's slower
- when word matching gets it wrong, you can see why

what it costs you: "get rid of" doesn't match "delete", because nobody put it in the synonym list. and if someone speaks Hindi on an English page, no words match at all. small pages are fine since everything fits anyway, but on big ones that's a real hole. it's on the [roadmap](roadmap.md).

## did it matter

the honest answer is partly. there are 58 runs of the new version saved, and in 45 of them the last page didn't fit and had to be cut. on Umami it was every single one. so the picking does get used.

what hasn't been measured is **how much** the smart picking beats just taking the first 2,200 tokens. there's a switch for that test (`--ablate ranking` in [`evals`](../evals)), but the free quota ran out before it finished. so if someone asks, say that.

## check yourself

<details>
<summary>40 rows, each with a Delete button. you say "delete Sarah Chen". why does her row win?</summary>

"delete" is on every row, so it's worth close to nothing. "sarah" and "chen" are each on one row, so they're worth a lot. that's IDF.
</details>

<details>
<summary>why are the rules first and the steps last?</summary>

the rules never change, so the provider can cache them. the steps go last because small models act mostly on what they just read.
</details>

<details>
<summary>it pressed the wrong button. where do you look first?</summary>

the trace. if the right button isn't in there, the picking is wrong. if it's in there and the model still chose another one, then it's the prompt or the model.
</details>

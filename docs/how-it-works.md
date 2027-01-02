# how it works

no AI background needed for this one. if a word is new, there's a [small word list](#words) at the bottom.

## in one breath

the voice is one button you add to a website. people type or say what they want, like "delete Sarah Chen", and it finds the right button on the page and presses it for them. or they ask "what is this?" and it answers from what's on the site.

the AI never touches the page. it only ever says **one** next step, as a small piece of JSON. normal code does the step, looks at the page again, and asks for the next one.

think of it like helping someone over the phone. they read you what's on their screen, you say "press Contacts", they press it, and then they tell you what changed. the AI is you on the phone, and our code is the person at the computer.

## the pieces

```mermaid
flowchart TB
  subgraph dev["1. your machine, when you build"]
    direction LR
    code["your source code<br/>and voice.notes.md"] --> scan["parser"] --> map["voice.map.json"]
  end
  subgraph browser["2. the visitor's browser"]
    direction LR
    page["the live page"] <--> agent["agent loop<br/>reads, presses, checks"]
    agent --> pick["picks what to send,<br/>hides emails and phones"]
  end
  subgraph server["3. your server"]
    direction LR
    limits["session<br/>and limits"] --> prompt["builds the prompt,<br/>checks the reply"]
  end
  groq["Groq<br/>Qwen picks the step, Whisper hears speech"]
  dev -- "a list of your screens" --> browser
  browser -- "request and page" --> server
  server -- "one next step" --> browser
  server <--> groq
```

three places, and each one has a reason to exist -

- **your machine, at build time.** a parser reads your code and writes a list of your screens and buttons. it runs once, so visitors pay nothing for it, and no AI sees your code
- **the browser.** the page is here, so the reading and clicking has to happen here
- **your server.** the API key is here, because anything in a browser can be stolen by opening the dev tools

## what happens when you say something

say someone holds Alt+V and says "delete Sarah Chen".

```mermaid
sequenceDiagram
  actor Person
  participant Agent as Agent (browser)
  participant Page
  participant Server
  participant AI as Groq
  Person->>Agent: holds Alt+V and talks
  Agent->>Server: the recording
  Server->>AI: Whisper, write this down
  AI-->>Agent: "delete Sarah Chen"
  loop up to 12 times
    Agent->>Page: read what's on screen
    Page-->>Agent: buttons, fields, text
    Agent->>Agent: keep what matters, hide emails
    Agent->>Server: request, page, steps so far
    Server->>AI: one next step please
    AI-->>Server: click e11
    Server-->>Agent: checked, and passed on
    opt it's risky
      Agent->>Person: Press Delete in row "Sarah Chen"?
      Person-->>Agent: yes
    end
    Agent->>Page: press it
    Page-->>Agent: what changed
  end
  Agent-->>Person: "Sarah Chen has been deleted."
```

in words -

1. **listen.** the microphone records until you let go, press again, or go quiet for about 2.5 seconds. hands-free, it waits for "that's it" instead. the recording goes to Whisper, which turns it into text. typing skips this
2. **skip the AI if we can.** "scroll down", "go back" and "open settings" are easy to understand without a model. so those run right away, for free
3. **read the page.** the way a screen reader does. every button, link and field gets an id like `e11`, a name, and the row or box it sits in
4. **pick.** a big page has hundreds of things on it. each one is scored against the request, and only the best ones that fit in about 2,200 tokens go
5. **ask for one step.** the AI answers with JSON, like `{ "kind": "act", "operation": "click", "target": "e11" }`
6. **check it.** is `e11` really on the page? is it risky? did we already do this? if it's risky, the person gets asked first
7. **do it, then look.** it presses the button, waits for the page to stop moving, reads it again and writes down the difference, like `Gone: Sarah Chen`
8. **repeat** from 3, with that difference added. it ends when the AI says finished, when it needs to ask something, or after 12 steps

## what the AI actually sees

this is real output from [`context.ts`](../packages/usethevoice/src/core/context.ts), for a made up CRM with six people in it. some rows are cut here so it's shorter -

```text
SITE NOTES
[k1] Tiny CRM keeps track of the people a small shop talks to. It is free.

OTHER SCREENS
[s1] Dashboard /
[s3] Settings /settings: Delete account

CURRENT SCREEN
/contacts

CONTROLS ON SCREEN
# Contacts
[e4] field "Search contacts" (empty)
[e5] button "New contact"
# row "Sarah Chen hidden-email-1"
[e10] link "Sarah Chen" -> /contacts/10
[e11] button "Delete"
```

no HTML and no screenshot. there are six buttons called "Delete" on that page, and the `# row` line is how it knows which one is Sarah's. her email never left the browser either, the AI only sees `hidden-email-1`.

## how it knows it worked

the AI saying "done" counts for nothing. after each press the code compares the page before and after -

- did the address change?
- did a dialog open or close?
- did something appear or go away?
- did a message like "required" show up?
- did a request to the app's own server fail?

that gives each step one of four results: `worked`, `failed`, `unsure` or `declined`. if the last step was `unsure`, the person gets told to have a quick look. if it `failed`, it says so, even if the AI thinks it went great.

## the states it can be in

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> thinking: you ask something
  thinking --> acting: it picked a step
  thinking --> approval: the step is risky
  approval --> acting: you say yes
  approval --> done: you say no
  acting --> thinking: look at the page again
  thinking --> done: finished, answered or stuck
  thinking --> error: the AI can't be reached
```

## where to find it in the code

```text
packages/usethevoice/src
  core/      the brain. no DOM and no network, so it's easy to test
    agent.ts      the loop above
    context.ts    picks what the AI sees
    safety.ts     decides what needs a yes
    privacy.ts    hides emails, phones and cards
    text.ts       words, synonyms and token counting
  react/     the browser side
    host.ts       reads the page, presses and types
    audio.ts      the microphone
    handsfree.ts  "hey voice" and "that's it"
    hook.tsx      ties it all together for React
    widget.tsx    the button and the panel
  server/    the /api/voice route
    index.ts      sessions, limits, errors
    prompt.ts     the instructions, and the check on every reply
    provider.ts   talks to Groq, swaps keys when one runs out
  cli/       npx usethevoice
    init.ts       sets it up in your project
    scan.ts       your code to voice.map.json
    learn.ts      tries tasks in your app and saves the ones that worked
```

## words

- **LLM** - the AI model. it reads text and writes text, and that's all it does
- **token** - a chunk of text, around 4 letters. you pay per token, and free plans limit them
- **context** - everything you send the model in one go. it remembers nothing between calls, so if it isn't in there, it doesn't know it
- **agent** - a model in a loop. it picks a step, code does it, it sees what happened, it picks again
- **prompt** - the text you send, including your instructions
- **structured output** - making the model reply in a fixed JSON shape so code can read it
- **DOM** - the live tree of elements that makes up a web page
- **AST** - code turned into a tree, so a program can read it properly
- **evals** - tests for AI. you run real tasks and count how many came out right

next up: [context-engineering.md](context-engineering.md)

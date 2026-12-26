// docs/agent-guide.md becomes /docs, /llms-full.txt and /llms.txt, so there is one place to edit.
import { readFileSync, writeFileSync } from "node:fs";
import { Marked } from "marked";
const site = "https://usethevoice.pages.dev", text = readFileSync("../../docs/agent-guide.md", "utf8");
const escape = value => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = value => value.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*]/g, "").trim();
const slug = value => plain(value).toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
const marked = new Marked({ renderer: {
  heading({ tokens, depth, text }) { return depth === 1 ? "" : `<h${depth} id="${slug(text)}"><a href="#${slug(text)}">${this.parser.parseInline(tokens)}</a></h${depth}>\n`; },
  code({ text, lang }) { return `<div class="code"><pre tabindex="0"><code${lang ? ` class="${lang}"` : ""}>${escape(text)}</code></pre><button type="button" class="copy">Copy</button></div>\n`; },
  image({ href, text }) { return `<img src="${href}" alt="${escape(text)}" width="1100" height="825" loading="lazy">`; },
} });
const sections = [...text.matchAll(/^## (.+)$/gm)].map(found => found[1]);
const questions = [...text.slice(text.indexOf("## questions people ask")).matchAll(/^### (.+)\n\n([\s\S]*?)(?=\n### |\n## |$(?![\s\S]))/gm)].map(([, name, answer]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text: plain(answer) } }));
const data = value => `<script type="application/ld+json">${JSON.stringify(value).replace(/</g, "\\u003c")}</script>`;
const description = "How to add The Voice to React, Next.js, Vue, Svelte, SvelteKit and Nuxt: where to run it, what it adds, every option, and how it works.";
writeFileSync("dist/docs.html", `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Docs: The Voice</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#123f33">
<link rel="canonical" href="${site}/docs">
<link rel="alternate" type="text/markdown" href="/llms-full.txt">
<meta property="og:title" content="Docs: The Voice"><meta property="og:description" content="${description}"><meta property="og:image" content="${site}/og.jpg"><meta property="og:url" content="${site}/docs"><meta property="og:type" content="article"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="preload" href="/fonts/caprasimo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/docs.css">
${data({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: questions })}
</head>
<body>
<a class="skip" href="#content">Skip to the docs</a>
<header><nav aria-label="Main"><a class="name" href="/">the voice</a><a href="https://github.com/romeirofernandes/thevoice">GitHub</a></nav><h1>The docs</h1><p>Short enough to read before your next nap.</p></header>
<div class="page">
<nav class="contents" aria-label="On this page"><ul>${sections.map(name => `<li><a href="#${slug(name)}">${escape(plain(name))}</a></li>`).join("")}</ul></nav>
<main id="content">
${marked.parse(text)}</main>
</div>
<footer><a href="/">Back to the meadow</a><a href="/llms-full.txt">This page as plain text</a><a href="/skill.md">Skill for coding agents</a></footer>
<script src="/docs.js" defer></script>
</body>
</html>
`);
writeFileSync("dist/llms-full.txt", text.replace(/\]\(\//g, `](${site}/`));
writeFileSync("dist/llms.txt", `# The Voice (usethevoice)

> A free, open source package that adds one button to a web app. People ask it what the site is, or tell it what they want done by typing or talking, and it clicks and types on the page for them. It works with React, Vue and Svelte on Vite, Next.js App Router, SvelteKit and Nuxt.

Install it in the frontend folder, next to its package.json (not the backend). At the top of a monorepo it finds the app by itself:

    npx https://usethevoice.pages.dev/i init

Things worth knowing:

- It shows every file it will change and asks first. \`--dry-run\` only prints the list, \`--yes\` skips the questions.
- It needs Node 20 or newer and a free Groq key in \`.env.local\` (\`.env\` for Nuxt). The key stays on the app's own server.
- Source code never goes to an AI. A local parser writes screen names and button labels to \`voice.map.json\`.
- It sends about 2,200 tokens of the page per step, does one thing, then checks the page before the next.
- It asks before it deletes, sends, pays or changes access. It is not a permission system.
- It is not published on npm yet, so install it from the address above.

## Docs

- [Everything on one page](${site}/llms-full.txt): install, frameworks, files it adds, options, server, limits, questions
- [Skill for coding agents](${site}/skill.md): the steps to set it up, check it and extend it
- [Docs for people](${site}/docs): the same guide with pictures

## Optional

- [Live demo](${site}/): the site runs the real thing on a small to-do list
- [Source code](https://github.com/romeirofernandes/thevoice): package, site and the 50 task evaluation
`);

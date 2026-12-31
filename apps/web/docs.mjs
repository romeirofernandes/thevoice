// docs/agent-guide.md becomes /docs, /llms-full.txt and /llms.txt, so there is one place to edit.
import { readFileSync, writeFileSync } from "node:fs";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Marked } from "marked";
import { createHighlighter } from "shiki";
const site = "https://usethevoice.pages.dev",
  text = readFileSync(new URL("../../docs/agent-guide.md", import.meta.url), "utf8");
const escape = value =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = value =>
  value
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]/g, "")
    .trim();
const slug = value =>
  plain(value)
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
// The page's own colours, on the dark green the code sits on.
const ink = (scope, foreground, fontStyle) => ({ scope, settings: { foreground, fontStyle } });
const theme = {
  name: "meadow",
  type: "dark",
  colors: { "editor.background": "#163e20", "editor.foreground": "#f5efd6" },
  settings: [
    { settings: { background: "#163e20", foreground: "#f5efd6" } },
    ink(["comment", "punctuation.definition.comment"], "#9fbb93", "italic"),
    ink(["string", "string.quoted", "punctuation.definition.string", "string.unquoted.argument.shell"], "#ffd166"),
    ink(["keyword", "storage", "keyword.control", "storage.type", "storage.modifier"], "#ffa98a"),
    ink(["keyword.operator", "punctuation", "meta.brace"], "#c5d3b4"),
    ink(
      ["entity.name.function", "support.function", "entity.name.command", "entity.name.tag", "support.class.component"],
      "#b5e17c",
    ),
    ink(["constant", "constant.numeric", "constant.language", "constant.other.option"], "#ffb8c6"),
    ink(
      [
        "entity.other.attribute-name",
        "variable.other.property",
        "meta.object-literal.key",
        "support.type.property-name",
      ],
      "#a9dcff",
    ),
    ink(["string.quoted punctuation", "punctuation.definition.string"], "#ffd166"),
  ],
};
const painter = await createHighlighter({ themes: [theme], langs: ["sh", "ts", "tsx", "json"] });
const paint = (code, lang) =>
  painter.getLoadedLanguages().includes(lang)
    ? painter
        .codeToTokens(code, { lang, theme: "meadow" })
        .tokens.map(line =>
          line
            .map(token =>
              token.color && token.color.toLowerCase() !== "#f5efd6"
                ? `<span style="color:${token.color}${token.fontStyle & 1 ? ";font-style:italic" : ""}">${escape(token.content)}</span>`
                : escape(token.content),
            )
            .join(""),
        )
        .join("\n")
    : escape(code);
const icon = shapes =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none">${shapes
    .map(
      ([tag, { key, ...rest }]) =>
        `<${tag} ${Object.entries(rest)
          .map(([name, value]) => `${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}="${value}"`)
          .join(" ")}/>`,
    )
    .join("")}</svg>`;
const copy = `<button type="button" class="copy" aria-label="Copy the code"><span class="swap" aria-hidden="true">${icon(Copy01Icon)}${icon(Tick02Icon)}</span></button>`;
const marked = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      return depth === 1
        ? ""
        : `<h${depth} id="${slug(text)}"><a href="#${slug(text)}">${this.parser.parseInline(tokens)}</a></h${depth}>\n`;
    },
    code({ text, lang }) {
      return `<div class="code"><pre tabindex="0"><code${lang ? ` class="${lang}"` : ""}>${paint(text, lang)}</code></pre>${copy}</div>\n`;
    },
    image({ href, text }) {
      return `<img src="${href}" alt="${escape(text)}" width="1100" height="825" loading="lazy">`;
    },
  },
});
const sections = [...text.matchAll(/^## (.+)$/gm)].map(found => found[1]);
const questions = [
  ...text
    .slice(text.indexOf("## questions people ask"))
    .matchAll(/^### (.+)\n\n([\s\S]*?)(?=\n### |\n## |$(?![\s\S]))/gm),
].map(([, name, answer]) => ({
  "@type": "Question",
  name,
  acceptedAnswer: { "@type": "Answer", text: plain(answer) },
}));
const data = value => `<script type="application/ld+json">${JSON.stringify(value).replace(/</g, "\\u003c")}</script>`;
// Curly quotes for reading. Code keeps the straight ones, and so do the files agents read.
const curly = html =>
  html.replace(
    /(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)|&#39;|&quot;|['"]/g,
    (mark, skip, at) =>
      skip ?? (mark === "'" || mark === "&#39;" ? "’" : /[\s(>]/.test(html[at - 1] ?? " ") ? "“" : "”"),
  );
export const contents = sections.map(name => ({ id: slug(name), label: curly(plain(name)) }));
/** Fills docs.html with the guide, the same way when developing and when building. */
export const docs = () => ({
  name: "docs",
  transformIndexHtml: {
    order: "post",
    handler(html) {
      const parts = {
        data: data({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: questions }),
        contents: `<script type="application/json" id="contents">${JSON.stringify(contents)}</script>`,
        guide: curly(marked.parse(text)),
      };
      return html.replace(/<!--(data|contents|guide)-->/g, (_, part) => parts[part]);
    },
  },
});
export function writeForAgents() {
  writeFileSync("dist/llms-full.txt", text.replace(/\]\(\//g, `](${site}/`));
  writeFileSync(
    "dist/llms.txt",
    `# The Voice (usethevoice)

> A free, open source package that adds one button to a web app. People ask it what the site is, or tell it what they want done by typing or talking, and it clicks and types on the page for them. It works with React, Vue and Svelte on Vite, Next.js App Router, SvelteKit and Nuxt.

Install it in the frontend folder, next to its package.json (not the backend). At the top of a monorepo it finds the app by itself:

    npx usethevoice init

Things worth knowing:

- It shows every file it will change and asks first. \`--dry-run\` only prints the list, \`--yes\` skips the questions.
- It needs Node 20 or newer and a free Groq key in \`.env.local\` (\`.env\` for Nuxt). The key stays on the app's own server.
- Source code never goes to an AI. A local parser writes screen names and button labels to \`voice.map.json\`.
- It sends about 2,200 tokens of the page per step, does one thing, then checks the page before the next.
- It asks before it deletes, sends, pays or changes access. It is not a permission system.

## Docs

- [Everything on one page](${site}/llms-full.txt): install, frameworks, files it adds, options, server, limits, questions
- [Skill for coding agents](${site}/skill.md): the steps to set it up, check it and extend it
- [Docs for people](${site}/docs): the same guide with pictures

## Optional

- [Live demo](${site}/): the site runs the real thing on a small to-do list
- [Source code](https://github.com/romeirofernandes/thevoice): package, site and the 50 task evaluation
`,
  );
}

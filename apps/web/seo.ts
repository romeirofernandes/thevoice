import { readFileSync } from "node:fs";
import { marked } from "marked";
export const agentGuide = readFileSync(
  new URL("../../docs/agent-guide.md", import.meta.url),
  "utf8",
);
const guideHtml = marked.parse(agentGuide, { async: false });
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
export function siteOrigin(value?: string) {
  if (!value) return undefined;
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("SITE_URL must be a public HTTP(S) origin.");
  return url.origin;
}
export function robots(origin?: string) {
  return `User-agent: *\nAllow: /\nDisallow: /api/\n${origin ? `Sitemap: ${origin}/sitemap.xml\n` : ""}`;
}
export function sitemap(origin: string) {
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/", "/docs"].map((path) => `<url><loc>${escape(origin + path)}</loc></url>`).join("")}</urlset>`;
}
export function llmsIndex(origin = "") {
  return `# the voice\n\n> An open-source TypeScript framework for voice control in React apps. Developer-owned backend, provider choice, and host permissions.\n\n## documentation\n- [Integration guide](${origin}/docs): client, backend, actions, privacy and deployment.\n- [Full agent reference](${origin}/llms-full.txt): setup instructions and integration examples.\n- [Source and local MCP](https://github.com/romeirofernandes/thevoice): source-distributed packages and read-only MCP setup.\n`;
}
export function renderSeoHtml(
  template: string,
  route: string,
  configuredOrigin?: string,
) {
  const origin = siteOrigin(configuredOrigin);
  const description =
    route === "/docs"
      ? "Integrate the voice into React or Next.js. Set up Hono, Groq or local models, registered actions, privacy controls, and the coding-agent MCP."
      : route === "/playground"
        ? "Try the voice in a working workspace. Speak or type commands to navigate, filter tasks, fill forms, and run approved workflows."
        : "Add voice control to your React app. Scroll, navigate, fill forms, and run workflows with an open-source framework you host and control.";
  const url = origin ? origin + route : undefined;
  const image = origin ? origin + "/og.png" : "/og.png";
  const schema = {
    "@context": "https://schema.org",
    "@type": route === "/docs" ? "TechArticle" : "SoftwareSourceCode",
    name: "the voice",
    description,
    ...(url ? { url } : {}),
    ...(route === "/docs"
      ? {
          about: {
            "@type": "SoftwareSourceCode",
            name: "the voice",
            programmingLanguage: "TypeScript",
          },
        }
      : {
          codeRepository: "https://github.com/romeirofernandes/thevoice",
          programmingLanguage: "TypeScript",
        }),
    license: "https://github.com/romeirofernandes/thevoice/blob/main/LICENSE",
    author: {
      "@type": "Person",
      name: "Romeiro Fernandes",
      url: "https://romeiro.dev",
    },
  };
  const head = `<title>the voice</title>
<meta name="description" content="${escape(description)}" />
<meta name="robots" content="${route === "/playground" ? "noindex, follow" : "index, follow, max-image-preview:large"}" />
${url ? `<link rel="canonical" href="${escape(url)}" /><meta property="og:url" content="${escape(url)}" />` : ""}
<meta property="og:type" content="website" /><meta property="og:site_name" content="the voice" />
<meta property="og:title" content="the voice" /><meta property="og:description" content="${escape(description)}" />
<meta property="og:image" content="${escape(image)}" /><meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" /><meta property="og:image:type" content="image/png" /><meta property="og:image:alt" content="the voice - a voice for every interface, with Renaissance hands reaching toward each other" />
<meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content="the voice" /><meta name="twitter:description" content="${escape(description)}" /><meta name="twitter:image" content="${escape(image)}" /><meta name="twitter:image:alt" content="the voice - a voice for every interface" />
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`;
  const body =
    route === "/docs"
      ? `<article>${guideHtml}</article>`
      : route === "/playground"
        ? `<h1>Try voice control in a working app</h1><p>Open the interactive workspace with JavaScript enabled to filter tasks, fill onboarding, or run an approved project workflow.</p><a href="/docs">Read the integration guide</a>`
        : `<h1>the voice</h1><h2>a voice for every interface.</h2><p>${escape(description)}</p><p>Give people a way to use your app with their voice. Keep the whole thing in your own codebase.</p><h2>try it on this page</h2><p>Enable JavaScript and click Speak now. Try “scroll down”, “find installation”, or “open the docs”.</p><h2>built for your app</h2><p>Use your backend, your API keys, and your choice of Groq or local Whisper and Ollama. Discover standard controls and routes, register business actions, and confirm consequential changes.</p><h2>installation</h2><p>Requires Node 22 or newer. Clone the source repository, install dependencies, and run both the frontend and Hono API.</p><pre><code>git clone https://github.com/romeirofernandes/thevoice.git\ncd thevoice\nnpm install\nnpm run dev</code></pre><p>Open http://127.0.0.1:5173. Configure a transcription provider in your backend environment for microphone input. Suggested typed examples also work without API keys.</p>`;
  const content = `<div class="static-page"><header><a href="/">the voice.</a><nav><a href="/docs">Documentation</a> · <a href="/playground">Workspace example</a> · <a href="https://github.com/romeirofernandes/thevoice">GitHub</a></nav></header><main>${body}</main></div>`;
  return template
    .replace(
      /<!--seo-head:start-->[\s\S]*?<!--seo-head:end-->/,
      `<!--seo-head:start-->${head}<!--seo-head:end-->`,
    )
    .replace(
      /<!--seo-content:start-->[\s\S]*?<!--seo-content:end-->/,
      `<!--seo-content:start-->${content}<!--seo-content:end-->`,
    );
}

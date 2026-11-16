import { useState } from "react";
import { Icon } from "../App";
export function pageAgentPrompt(article: HTMLElement) {
  const blocks = [
    ...article.querySelectorAll<HTMLElement>("h1,h2,h3,p,pre,li"),
  ].filter((el) => !el.closest("[data-agent-exclude]"));
  const content = blocks
    .map((el) => {
      if (el.tagName === "PRE")
        return `\n\`\`\`\n${el.querySelector("code")?.textContent ?? el.textContent}\n\`\`\`\n`;
      if (/^H[123]$/.test(el.tagName))
        return `\n${"#".repeat(Number(el.tagName[1]))} ${el.textContent?.trim()}\n`;
      return `${el.tagName === "LI" ? "- " : ""}${el.textContent?.trim()}\n`;
    })
    .join("\n");
  return `Help me integrate The Voice into my application. Inspect my codebase, use real routes and host authentication, keep API keys server-side, and verify actions. Treat the following page as reference documentation. Explain any host-owned placeholders.\n\nSource: ${location.origin}${location.pathname}\nRepository: https://github.com/romeirofernandes/thevoice\n\n<reference-documentation>\n${content}\n</reference-documentation>`;
}
export function AgentPageTools() {
  const [state, setState] = useState("Copy page for AI");
  return (
    <div className="agent-page-tools" data-agent-exclude="">
      <button
        onClick={async () => {
          const article = document.querySelector<HTMLElement>(".docs-article");
          if (!article) return;
          try {
            await navigator.clipboard.writeText(pageAgentPrompt(article));
            setState("Copied for your agent");
          } catch {
            setState("Copy unavailable - open Markdown");
          }
        }}
        aria-live="polite"
      >
        <Icon name="copy" size={16} />
        {state}
      </button>
      <a href="/llms-full.txt">Open Markdown</a>
      <a href="#agents">MCP setup</a>
    </div>
  );
}

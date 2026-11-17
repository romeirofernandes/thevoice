import { useEffect, useRef, useState } from "react";
import { ActionSwapBlurButton } from "./motion/action-swap-blur";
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
  return `Help me integrate The Voice into my application. Inspect my codebase, use real routes and host authentication, keep API keys server-side, and verify actions. Treat the following page as reference documentation. Implement the integration in this host project: install the current packages, mount the generated VoiceLayer once across all pages, wire the host router and authenticated backend endpoints, configure approved project context, and test the complete request flow. Resolve example placeholders against the real host code. Never reuse the public demo backend or its anonymous session as host authentication. If a required host decision cannot be inferred, state the specific blocker. Report files changed, environment variable names without values, and exact run and test commands.\n\nSource: ${location.origin}${location.pathname}\nRepository: https://github.com/romeirofernandes/thevoice\n\n<reference-documentation>\n${content}\n</reference-documentation>`;
}
export function AgentPageTools() {
  const [state, setState] = useState("copy");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
  }, []);

  const showFeedback = (nextState: "copied" | "error") => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    setState(nextState);
    resetTimer.current = setTimeout(() => {
      setState("copy");
      resetTimer.current = null;
    }, 1800);
  };

  return (
    <div className="agent-page-tools" data-agent-exclude="">
      <a href="/llms-full.txt">Open Markdown</a>
      <a href="#agents">MCP setup</a>
      <ActionSwapBlurButton
        className="copy-page-button"
        style={{ borderRadius: 6, width: 236, justifyContent: "center" }}
        items={[
          { id: "copy", label: "Copy page for AI", icon: <Icon name="copy" size={16} /> },
          { id: "copied", label: "Copied for your agent", icon: <Icon name="check" size={16} /> },
          { id: "error", label: "Open Markdown to copy", ariaLabel: "Copy unavailable - open Markdown", icon: <Icon name="copy" size={16} /> },
        ]}
        value={state}
        cycle={false}
        onClick={async () => {
          const article = document.querySelector<HTMLElement>(".docs-article");
          if (!article) return;
          try {
            await navigator.clipboard.writeText(pageAgentPrompt(article));
            showFeedback("copied");
          } catch {
            showFeedback("error");
          }
        }}
        aria-live="polite"
      />
    </div>
  );
}

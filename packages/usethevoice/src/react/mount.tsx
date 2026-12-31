import { createRoot } from "react-dom/client";
import { Voice, type VoiceProps } from "./widget.js";

export const defineVoice = (config: Partial<VoiceProps>) => config;
/** Adds the widget in its own React root, so it works next to any app without touching its tree. */
export function mountVoice(config: VoiceProps = {}) {
  const existing = document.querySelector("[data-usethevoice-root]");
  if (existing) return () => {};
  const element = document.createElement("div");
  element.setAttribute("data-usethevoice-root", "");
  document.body.append(element);
  const root = createRoot(element);
  root.render(<Voice {...config} />);
  return () => {
    root.unmount();
    element.remove();
  };
}

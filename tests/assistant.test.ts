// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { VoiceAssistant } from "../packages/react/src/assistant";
it("mounts the floating assistant and answers an informational request without executing actions", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const execute = vi.fn();
  const planner = vi.fn(async () => ({ message: "This app tracks projects. You can create a project or view your tasks.", steps: [] }));
  const element = document.createElement("div"); document.body.append(element);
  const root = createRoot(element);
  await act(async () => root.render(createElement(VoiceAssistant, { options: { policy: "automatic", host: { snapshot: () => ({ route: "/", revision: "1", capabilities: [] }), execute }, planner } })));
  await act(async () => (element.querySelector(".tv-launcher") as HTMLButtonElement).click());
  expect(element.textContent).toContain("Voice settings");
  await act(async () => [...element.querySelectorAll("button")].find(b => b.textContent === "What can I do here?")!.click());
  expect(element.textContent).toContain("This app tracks projects.");
  expect(execute).not.toHaveBeenCalled();
  await act(async () => root.unmount()); element.remove();
});

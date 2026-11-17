// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { VoiceAssistant } from "../packages/react/src/assistant";
import { MicrophoneCapture, type CaptureOptions } from "../packages/react/src/audio";
vi.mock("../packages/react/src/orb/shdr-14.js", () => ({ Shdr14: () => null }));
let capture: CaptureOptions;
let recording = false;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(MicrophoneCapture.prototype, "start").mockImplementation(async options => { capture = options; recording = true; options.onStart?.(); options.onLevel?.(.6); });
  vi.spyOn(MicrophoneCapture.prototype, "stop").mockImplementation(discard => { if (recording) { recording = false; if (!discard) capture.onAudio(new Blob(["voice"])); } });
});
afterEach(() => { recording = false; vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function fixture(behavior: "hold" | "toggle") {
  const planner = vi.fn(async () => ({ message: "This app tracks projects.", steps: [] }));
  const element = document.createElement("div"); document.body.append(element);
  const root = createRoot(element);
  await act(async () => root.render(createElement(VoiceAssistant, { spokenReplies: false, settings: { keybindingBehavior: behavior }, transcribe: async () => "what is this app", options: { policy: "automatic", host: { snapshot: () => ({ route: "/", revision: "1", capabilities: [] }), execute: vi.fn() }, planner } })));
  const key = async (type: string, repeat = false) => act(async () => { window.dispatchEvent(new KeyboardEvent(type, { key: "v", code: "KeyV", altKey: true, repeat, bubbles: true })); });
  const dispose = async () => { await act(async () => root.unmount()); element.remove(); };
  return { element, key, planner, dispose };
}
it("records while held, shows the actual level, sends on release, and keeps settings closed", async () => {
  const f = await fixture("hold");
  expect(f.element.querySelector("input,textarea,select")).toBeNull();
  await f.key("keydown");
  expect(f.element.querySelector(".tv-waveform")).not.toBeNull();
  expect(f.element.textContent).toContain("release to send");
  expect(f.planner).not.toHaveBeenCalled();
  await f.key("keydown", true);
  expect(MicrophoneCapture.prototype.start).toHaveBeenCalledTimes(1);
  await f.key("keyup");
  expect(f.planner).toHaveBeenCalledTimes(1);
  expect(f.element.textContent).toContain("This app tracks projects.");
  expect(f.element.querySelector(".tv-preferences")).toBeNull();
  await f.dispose();
});
it("toggle mode waits for the second press, not the first release", async () => {
  const f = await fixture("toggle");
  await f.key("keydown"); await f.key("keyup");
  expect(f.planner).not.toHaveBeenCalled();
  await f.key("keydown"); await f.key("keyup");
  expect(f.planner).toHaveBeenCalledTimes(1);
  await f.dispose();
});
it("losing focus cancels held audio instead of sending it", async () => {
  const f = await fixture("hold");
  await f.key("keydown");
  await act(async () => window.dispatchEvent(new Event("blur")));
  await f.key("keyup");
  expect(f.planner).not.toHaveBeenCalled();
  await f.dispose();
});

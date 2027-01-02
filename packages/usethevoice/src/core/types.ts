import type { z } from "zod";

/** One thing on the page a person could use. `where` is the row, card, dialog or section it sits in. */
export interface ScreenItem {
  id: string;
  kind: "link" | "button" | "field" | "choice" | "toggle" | "option" | "action" | "panel";
  name: string;
  where?: string;
  value?: string;
  state?: string;
  options?: string[];
  path?: string;
  risky?: boolean;
  disabled?: boolean;
  description?: string;
  /** It only changes what's shown, whatever it's called: a tab, a day in a calendar. */
  view?: boolean;
  /** It opens a menu, a panel or a screen. */
  opens?: boolean;
  /** For a field: the button Enter would press. */
  submits?: string;
}
export interface ScreenText {
  id: string;
  text: string;
  heading?: string;
  /** It is a heading itself. */ title?: boolean;
}
export interface Screen {
  route: string;
  title: string;
  description?: string;
  dialog?: string;
  /** Whether the page looks dark. Some buttons change that and nothing else. */
  dark?: boolean;
  items: ScreenItem[];
  texts: ScreenText[];
  alerts: string[];
}

/** Built from source on the developer's machine. Contains labels and paths, never code. */
export interface MapScreen {
  id: string;
  path: string;
  name: string;
  headings?: string[];
  controls?: { kind: string; name: string; risky?: boolean }[];
  links?: string[];
}
export interface Flow {
  id: string;
  goal: string;
  route: string;
  steps: { operation: Operation; name: string; where?: string; value?: string }[];
}
export interface SiteMap {
  version: 1;
  screens: MapScreen[];
  knowledge?: { id: string; text: string }[];
}

export const operations = ["open", "click", "fill", "choose", "press", "scroll", "action", "look_up"] as const;
export type Operation = (typeof operations)[number];
export interface Action {
  operation: Operation;
  target: string;
  value: string;
}

/** What the model returns each turn. Every field is always present so strict output works. */
export interface Decision {
  kind: "act" | "answer" | "ask_user" | "finished" | "off_topic";
  say: string;
  operation: Operation | "none";
  target: string;
  value: string;
  /** Other fields of the same form to fill in the same go. Only used with "fill". */
  also: { target: string; value: string }[];
  sources: string[];
  /** Something on this screen that a later step will need. The next request won't show this screen again. */
  note: string;
  /** The model thinks this is hard to undo. It can add a question, never remove one. */
  risky?: boolean;
}

export interface Outcome {
  ok: boolean;
  changed: boolean;
  evidence: string;
  alerts?: string[];
}
export type StepStatus = "worked" | "unsure" | "failed" | "declined";
export interface Step {
  action: Action;
  label: string;
  status: StepStatus;
  evidence: string;
  route: string;
}
export interface Turn {
  role: "user" | "assistant";
  text: string;
}

export interface TracePart {
  kind: "text" | "item" | "screen" | "flow" | "knowledge";
  label: string;
  tokens: number;
  why: string;
}
export interface Trace {
  budget: number;
  used: number;
  considered: number;
  kept: number;
  parts: TracePart[];
}

export interface StepRequest {
  now?: string;
  goal: string;
  context: string;
  steps: string[];
  notes: string[];
  chat: Turn[];
}
export type Planner = (request: StepRequest, signal: AbortSignal) => Promise<Decision>;

export interface RegisteredAction {
  id: string;
  name: string;
  description?: string;
  input: z.ZodType;
  risky?: boolean;
  run: (input: unknown, signal: AbortSignal) => Promise<string | void> | string | void;
}
export interface Host {
  read(): Screen;
  act(action: Action, signal: AbortSignal): Promise<Outcome>;
}

export interface AgentState {
  status: "idle" | "thinking" | "acting" | "approval" | "done" | "error";
  /** done = finished or answered. asked = waiting on the person. stopped = gave up, declined or cancelled. */
  result?: "answered" | "finished" | "asked" | "off_topic" | "stopped";
  message: string;
  goal: string;
  steps: Step[];
  sources: { id: string; label: string; path?: string }[];
  trace?: Trace;
  pending?: {
    label: string;
    reason: string;
    /** We don't know that it's risky, we just can't tell. */ unsure?: boolean;
  };
}

/** One finished request, for the site's owner. Contact details are already hidden. */
export interface Activity {
  goal: string;
  route: string;
  result: NonNullable<AgentState["result"]> | "error";
  steps: { label: string; status: StepStatus }[];
  /** What it asked first, and what the person said. */
  asked: { label: string; agreed: boolean }[];
  ms: number;
}

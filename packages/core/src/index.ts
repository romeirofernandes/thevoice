import { z } from "zod";
export { z };

export type Policy = "automatic" | "registered";
export type VoiceMode = "push-to-talk" | "hands-free" | "wake-phrase";
export const stepSchema = z
  .object({
    id: z.string().min(1).max(80),
    operation: z.enum([
      "navigate",
      "click",
      "fill",
      "select",
      "action",
      "read",
      "scroll",
      "find",
    ]),
    target: z.string().min(1).max(200),
    args: z.record(z.string(), z.unknown()).default({}),
    dependsOn: z.array(z.string()).max(20).default([]),
  })
  .strict();
export const planSchema = z
  .object({
    message: z.string().max(4000),
    clarification: z.string().max(1000).optional(),
    continue: z.boolean().optional(),
    steps: z.array(stepSchema).max(30),
  })
  .strict();
export type Step = z.infer<typeof stepSchema>;
export type Plan = z.infer<typeof planSchema>;
export interface Capability {
  id: string;
  name: string;
  kind: "route" | "button" | "field" | "select" | "action" | "content" | "page";
  description?: string;
  value?: string;
  options?: string[];
  inputSchema?: Record<string, unknown>;
  consequential?: boolean;
  disabled?: boolean;
}
export interface Snapshot {
  route: string;
  capabilities: Capability[];
  revision: string;
}
export interface Turn {
  role: "user" | "assistant";
  content: string;
}
export interface PlanRequest {
  /** Server-selected reference material; never accepted from the browser endpoint. */
  context?: string;
  /** Developer-published feature documentation, treated as untrusted reference text. */
  reference?: string;
  text: string;
  snapshot: Snapshot;
  history: Turn[];
}
export interface Outcome {
  evidence?: string;
  verified: boolean;
  data?: unknown;
}
export interface HostAdapter {
  snapshot(): Snapshot;
  execute(step: Step, signal: AbortSignal): Promise<Outcome>;
}
export type StepStatus =
  "completed" | "unverified" | "failed" | "skipped" | "cancelled";
export interface StepResult {
  step: Step;
  status: StepStatus;
  message: string;
  data?: unknown;
}
export interface State {
  status: "idle" | "planning" | "approval" | "executing" | "done" | "error";
  message: string;
  plan?: Plan;
  results: StepResult[];
  history: Turn[];
}
export interface ConversationStorage {
  load(scope: string): Promise<{ expiresAt: number; history: Turn[] } | null>;
  save(
    scope: string,
    value: { expiresAt: number; history: Turn[] },
  ): Promise<void>;
  delete(scope: string): Promise<void>;
}
export interface VoiceOptions {
  policy: Policy;
  host: HostAdapter;
  planner: (request: PlanRequest, signal: AbortSignal) => Promise<Plan>;
  confirm?: (capability: Capability, step: Step) => boolean;
  previewThreshold?: number;
  incremental?: boolean;
  maxSteps?: number;
  timeoutMs?: number;
  persistence?: {
    storage: ConversationStorage;
    scope: string;
    retentionMs: number;
  };
}
const initial = (): State => ({
  status: "idle",
  message: "Ready when you are.",
  results: [],
  history: [],
});
export function orderedSteps(plan: Plan): Step[] {
  const ids = new Set(plan.steps.map((s) => s.id));
  if (ids.size !== plan.steps.length)
    throw new Error("Plan contains duplicate step identifiers.");
  const sorted: Step[] = [],
    visited = new Set<string>(),
    visiting = new Set<string>();
  const visit = (step: Step) => {
    if (visited.has(step.id)) return;
    if (visiting.has(step.id))
      throw new Error("Plan contains a dependency cycle.");
    visiting.add(step.id);
    for (const id of step.dependsOn) {
      const dependency = plan.steps.find((s) => s.id === id);
      if (!dependency) throw new Error("Plan references a missing dependency.");
      visit(dependency);
    }
    visiting.delete(step.id);
    visited.add(step.id);
    sorted.push(step);
  };
  plan.steps.forEach(visit);
  return sorted;
}
export function validateStep(
  step: Step,
  snapshot: Snapshot,
  policy: Policy,
): Capability {
  const cap = snapshot.capabilities.find((c) => c.id === step.target);
  if (!cap || cap.disabled)
    throw new Error(`Target is unavailable: ${step.target}.`);
  const expected: Record<Step["operation"], Capability["kind"][]> = {
    navigate: ["route"],
    click: ["button"],
    fill: ["field"],
    select: ["select"],
    action: ["action"],
    read: ["content", "field", "select"],
    scroll: ["page", "content"],
    find: ["page"],
  };
  if (!expected[step.operation].includes(cap.kind))
    throw new Error(
      `Operation ${step.operation} is not supported by ${cap.name}.`,
    );
  if (policy === "registered" && step.operation === "click")
    throw new Error(
      "This project requires a registered action for submissions and saved changes.",
    );
  return cap;
}
export class VoiceController {
  private state: State = initial();
  private listeners = new Set<() => void>();
  private abort?: AbortController;
  private approvalRevision?: string;
  private disposed = false;
  constructor(private options: VoiceOptions) {
    if (!["automatic", "registered"].includes(options.policy))
      throw new Error("Choose an execution policy before enabling The Voice.");
    const p = options.persistence;
    if (p && (!p.scope.trim() || p.retentionMs <= 0))
      throw new Error(
        "Persistence requires an authenticated scope and positive retention.",
      );
  }
  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<State>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  private async remember() {
    const p = this.options.persistence;
    if (p)
      try {
        await p.storage.save(p.scope, {
          expiresAt: Date.now() + p.retentionMs,
          history: this.state.history.slice(-24),
        });
      } catch {
        this.update({
          message: `${this.state.message} Conversation could not be saved.`,
        });
      }
  }
  async restore() {
    const p = this.options.persistence;
    if (!p || this.state.status !== "idle") return;
    const stored = await p.storage.load(p.scope);
    if (stored && stored.expiresAt > Date.now())
      this.update({
        history: stored.history.slice(-24),
        message: "Conversation restored. What would you like to do?",
      });
    else if (stored) await p.storage.delete(p.scope);
  }
  async clear() {
    this.cancel();
    this.update(initial());
    const p = this.options.persistence;
    if (p) await p.storage.delete(p.scope);
  }
  async submit(text: string) {
    if (this.disposed) return;
    text = text.trim();
    if (!text) return;
    if (text.length > 4000) {
      this.update({
        status: "error",
        message: "Keep requests under 4,000 characters.",
      });
      return;
    }
    if (["planning", "executing", "approval"].includes(this.state.status))
      throw new Error("Finish or cancel the current request first.");
    this.abort = new AbortController();
    const signal = this.abort.signal;
    this.update({
      status: "planning",
      message: "Understanding your request…",
      results: [],
      plan: undefined,
      history: [
        ...this.state.history,
        { role: "user" as const, content: text },
      ].slice(-24),
    });
    const timer = setTimeout(
      () =>
        this.abort?.abort(
          new Error("Request timed out. Try a smaller request."),
        ),
      this.options.timeoutMs ?? 60000,
    );
    try {
      await this.planNext(text, this.state.history.slice(0, -1), signal);
    } catch (error) {
      this.update({
        status: signal.aborted ? "done" : "error",
        message: errorMessage(signal.aborted ? signal.reason : error),
      });
    } finally {
      clearTimeout(timer);
    }
  }
  private async planNext(text: string, history: Turn[], signal: AbortSignal) {
    const plan = planSchema.parse(await this.options.planner(
      { text, snapshot: this.options.host.snapshot(), history }, signal,
    ));
    signal.throwIfAborted();
    if ((plan.continue && (!this.options.incremental || plan.steps.length !== 1)) || plan.steps.length > (this.options.maxSteps ?? 20))
      throw new Error(
        "This request has too many steps. Split it into smaller requests.",
      );
    orderedSteps(plan);
    if (plan.clarification || plan.steps.length === 0) {
      const message = plan.clarification || plan.message;
      this.update({
        status: "done",
        plan,
        message,
        history: [
          ...this.state.history,
          { role: "assistant" as const, content: message },
        ].slice(-24),
      });
      await this.remember();
      return;
    }
    const snapshot = this.options.host.snapshot();
    // Future-screen targets are revalidated when reached, never authorized from map metadata alone.
    const consequential = plan.steps.some((step) => {
      const cap = snapshot.capabilities.find((c) => c.id === step.target);
      return (
        step.operation === "click" ||
        (step.operation === "action" &&
          (!cap || cap.consequential !== false)) ||
        (!!cap && (cap.consequential || this.options.confirm?.(cap, step)))
      );
    });
    if (
      consequential ||
      plan.steps.length >= (this.options.previewThreshold ?? 4)
    ) {
      this.approvalRevision = snapshot.revision;
      this.update({
        status: "approval",
        plan: structuredClone(plan),
        message: "Review these actions before continuing.",
      });
      return;
    }
    this.update({ plan });
    await this.execute(plan, signal);
  }
  async approve() {
    if (this.state.status !== "approval" || !this.state.plan) return;
    if (this.options.host.snapshot().revision !== this.approvalRevision) {
      this.update({
        status: "error",
        plan: undefined,
        message:
          "The page changed after the preview. Please repeat your request to review an updated plan.",
      });
      return;
    }
    this.abort = new AbortController();
    const timer = setTimeout(
      () => this.abort?.abort(new Error("Execution timed out.")),
      this.options.timeoutMs ?? 60000,
    );
    try {
      await this.execute(this.state.plan, this.abort.signal);
    } catch (error) {
      this.update({ status: this.abort.signal.aborted ? "done" : "error", message: errorMessage(error) });
    } finally {
      clearTimeout(timer);
    }
  }
  cancel() {
    this.abort?.abort(
      new Error("Request cancelled. Completed changes remain in place."),
    );
    if (["approval", "planning", "executing"].includes(this.state.status))
      this.update({
        status: "done",
        plan: undefined,
        message: "Request cancelled. Completed changes remain in place.",
      });
  }
  private async execute(plan: Plan, signal: AbortSignal) {
    this.update({ status: "executing", message: plan.message });
    const completedEarlier = this.options.incremental ? this.state.results : [];
    const results: StepResult[] = [];
    for (const step of orderedSteps(plan)) {
      if (signal.aborted) {
        results.push({
          step,
          status: "cancelled",
          message: "Not started after cancellation.",
        });
        continue;
      }
      if (
        step.dependsOn.some(
          (id) => results.find((r) => r.step.id === id)?.status !== "completed",
        )
      ) {
        results.push({
          step,
          status: "skipped",
          message: "A prerequisite did not complete successfully.",
        });
        continue;
      }
      try {
        validateStep(step, this.options.host.snapshot(), this.options.policy);
        const outcome = await this.options.host.execute(step, signal);
        results.push({
          step,
          status: outcome.verified ? "completed" : "unverified",
          message:
            outcome.evidence ||
            (outcome.verified
              ? "Completed."
              : "Attempted; completion could not be verified."),
          data: outcome.data,
        });
      } catch (error) {
        results.push({
          step,
          status: signal.aborted ? "cancelled" : "failed",
          message: errorMessage(error),
        });
      }
      this.update({ results: [...completedEarlier, ...results] });
    }
    if (plan.continue && results.every(result => result.status === "completed") && !signal.aborted) {
      const all = [...completedEarlier, ...results];
      if (all.length >= 5) throw new Error("I stopped after five actions. Check the changes before continuing.");
      const history = this.state.history;
      const original = [...history].reverse().find(turn => turn.role === "user");
      if (!original) throw new Error("The original request is unavailable.");
      const evidence = all.map(result => result.step.operation + " " + result.step.target + ": " + result.message).join("\n");
      this.update({ status: "planning", message: "Checking what changed…" });
      await this.planNext(original.content, [...history.slice(-23), { role: "assistant", content: "Completed effects in this request:\n" + evidence }], signal);
      return;
    }
    results.unshift(...completedEarlier);
    const count = (status: StepStatus) =>
      results.filter((r) => r.status === status).length;
    const successful = results.filter(r => r.status === "completed");
    const describe = (result: StepResult) => {
      const step = result.step;
      const label = this.options.host.snapshot().capabilities.find(c => c.id === step.target)?.name;
      if (step.operation === "scroll" && result.message.startsWith("Already")) return "You’re already there.";
      if (step.operation === "scroll") return "I've moved " + (step.args.direction === "top" ? "to the top" : step.args.direction === "bottom" ? "to the bottom" : step.args.direction === "up" ? "up" : "down") + ".";
      if (step.operation === "navigate") return label ? `You're now on ${label}.` : "I've opened that page.";
      if (step.operation === "find") return result.message;
      if (step.operation === "read") return result.message;
      if (step.operation === "fill" || step.operation === "select") return label ? `I've updated ${label}.` : "I've updated that field.";
      return label ? `Done. ${label} is complete.` : "That's done.";
    };
    const message = signal.aborted ? "I've stopped. Any changes already made are still there."
      : count("failed") ? "I couldn't finish everything. Please check the result before trying again."
      : count("unverified") || count("skipped") ? "I've tried that, but I couldn't confirm it finished. Please check before trying again."
      : successful.slice(0, 3).map(describe).join(" ") || "There's nothing to change.";
    const summary = results
      .map(
        (r) =>
          `${r.step.operation} ${r.step.target}: ${r.status} (${r.message})`,
      )
      .join("\n");
    this.update({
      status: "done",
      results,
      message,
      history: [
        ...this.state.history,
        { role: "assistant" as const, content: `${message}\n${summary}` },
      ].slice(-24),
    });
    await this.remember();
  }
  dispose() {
    this.cancel();
    this.disposed = true;
    this.listeners.clear();
    this.state = initial();
  }
}
export function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Try again.";
}
export function httpPlanner(
  endpoint: string,
  headers?: HeadersInit,
): VoiceOptions["planner"] {
  return async (request, signal) => {
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? "Sign in to use voice control."
          : "The voice service could not process this request.",
      );
    return planSchema.parse(await response.json());
  };
}

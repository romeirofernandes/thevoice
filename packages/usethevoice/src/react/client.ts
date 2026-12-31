import type { Activity, Decision, StepRequest } from "../core/types.js";
import { PlannerError } from "../core/agent.js";

export interface VoiceClient {
  planner(request: StepRequest, signal: AbortSignal): Promise<Decision>;
  transcribe(audio: Blob, signal: AbortSignal): Promise<string>;
  /** Tells the server how a request went. Nobody waits for it, and nothing breaks without it. */
  report(activity: Activity): void;
}
export function voiceClient(endpoint = "/api/voice"): VoiceClient {
  let opened = false;
  const open = async (signal: AbortSignal) => {
    const session = await fetch(`${endpoint}/session`, { method: "POST", credentials: "same-origin", signal });
    if (!session.ok)
      throw new PlannerError(
        ((await session.json().catch(() => ({}))) as { error?: string }).error ?? "Sign in to use this.",
      );
    opened = true;
  };
  const post = async <T>(path: string, init: () => RequestInit, signal: AbortSignal): Promise<T> => {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        if (!opened) await open(signal);
        response = await fetch(`${endpoint}/${path}`, {
          method: "POST",
          credentials: "same-origin",
          signal,
          ...init(),
        });
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof PlannerError) throw error;
        throw new PlannerError(
          navigator.onLine === false
            ? "You're offline. Try again when you're back."
            : "I couldn't reach the server. Try again.",
          attempt ? undefined : 800,
        );
      }
      const body = (await response.json().catch(() => ({}))) as T & { error?: string; retryAfter?: number };
      if (response.ok) return body;
      if (response.status === 401 && attempt === 0) {
        opened = false;
        continue;
      }
      // Short waits are worth holding for. Daily limits are not.
      throw new PlannerError(
        body.error ?? "The AI didn't answer. Try again.",
        response.status === 429 ? body.retryAfter : undefined,
      );
    }
  };
  return {
    report: activity => {
      // Nothing reached the server, so there's no visit to add this to.
      if (!opened) return;
      void fetch(`${endpoint}/activity`, {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(activity),
      }).catch(() => {});
    },
    planner: (request, signal) =>
      post("step", () => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) }), signal),
    transcribe: async (audio, signal) =>
      (
        await post<{ text: string }>(
          "transcribe",
          () => {
            const form = new FormData();
            form.append("audio", audio, "speech");
            return { body: form };
          },
          signal,
        )
      ).text,
  };
}

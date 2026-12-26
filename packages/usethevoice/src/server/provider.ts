import { decisionJsonSchema, decisionSchema, systemPrompt, userPrompt, type StepBody } from "./prompt.js";
import type { Decision } from "../core/types.js";

export interface Usage { model: string; input: number; cached: number; output: number; ms: number }
export interface Provider {
  decide(body: StepBody, signal: AbortSignal): Promise<Decision>;
  transcribe?(audio: File, signal: AbortSignal): Promise<string>;
}
export class BusyError extends Error { constructor(public retryAfter: number) { super("The AI is busy."); } }
export interface GroqOptions {
  /** With several keys, the next is used while one that hit its limit rests. */
  apiKeys: string[];
  model?: string;
  speechModel?: string;
  /** Any OpenAI-compatible address, including one on your own machine. */
  baseUrl?: string;
  onUsage?: (usage: Usage) => void;
}
export function groq(options: GroqOptions): Provider {
  const keys = options.apiKeys.map(key => ({ key, rest: 0 }));
  const model = options.model ?? "openai/gpt-oss-120b";
  const base = (options.baseUrl ?? "https://api.groq.com/openai/v1").replace(/\/$/, "");
  const call = async (path: string, init: (key: string) => RequestInit, signal: AbortSignal) => {
    for (let tries = 0; tries < keys.length; tries++) {
      const now = Date.now();
      // Stay on one key while it works: the provider remembers the start of the prompt per key.
      const slot = keys.find(item => item.rest <= now);
      if (!slot) break;
      const response = await fetch(base + path, { ...init(slot.key), signal });
      if (response.status === 429) {
        const seconds = Number(response.headers.get("retry-after")) || 20;
        slot.rest = Date.now() + seconds * 1000;
        continue;
      }
      if (response.status === 401 || response.status === 403) { slot.rest = Date.now() + 3_600_000; continue; }
      return response;
    }
    throw new BusyError(Math.max(1000, Math.min(...keys.map(item => item.rest)) - Date.now()));
  };
  const oss = /gpt-oss/.test(model);
  return {
    async decide(body, signal) {
      for (let attempt = 0; ; attempt++) {
        const started = Date.now();
        const response = await call("/chat/completions", key => ({
          method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model, temperature: 0.2, max_completion_tokens: 1200,
            ...(oss ? { reasoning_effort: "low", include_reasoning: false } : /qwen/.test(model) ? { reasoning_effort: "none" } : {}),
            response_format: { type: "json_schema", json_schema: { name: "decision", strict: oss, schema: decisionJsonSchema } },
            messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt(body) }],
          }),
        }), signal);
        const data = await response.json().catch(() => undefined) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens: number; completion_tokens: number; prompt_tokens_details?: { cached_tokens?: number } } } | undefined;
        if (data?.usage) options.onUsage?.({ model, input: data.usage.prompt_tokens, cached: data.usage.prompt_tokens_details?.cached_tokens ?? 0, output: data.usage.completion_tokens, ms: Date.now() - started });
        try {
          if (!response.ok) throw new Error(`Provider answered ${response.status}`);
          return decisionSchema.parse(JSON.parse(data?.choices?.[0]?.message?.content ?? ""));
        } catch (error) { if (attempt >= 1) throw error; }
      }
    },
    async transcribe(audio, signal) {
      const response = await call("/audio/transcriptions", key => {
        const form = new FormData();
        form.append("file", audio, audio.name || "speech.webm");
        form.append("model", options.speechModel ?? "whisper-large-v3-turbo");
        form.append("response_format", "verbose_json");
        form.append("temperature", "0");
        return { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form };
      }, signal);
      if (!response.ok) throw new Error(`Provider answered ${response.status}`);
      const data = await response.json() as { text?: string; segments?: { no_speech_prob?: number }[] };
      // Whisper makes words up when it hears nothing.
      if (data.segments?.length && data.segments.every(segment => (segment.no_speech_prob ?? 0) > 0.6)) return "";
      return (data.text ?? "").trim();
    },
  };
}

import { decisionJsonSchema, decisionSchema, systemPrompt, userPrompt, type StepBody } from "./prompt.js";
import type { Decision } from "../core/types.js";

export interface Usage {
  model: string;
  input: number;
  cached: number;
  output: number;
  ms: number;
}
export interface Provider {
  decide(body: StepBody, signal: AbortSignal): Promise<Decision>;
  transcribe?(audio: File, signal: AbortSignal): Promise<string>;
}
export class BusyError extends Error {
  constructor(public retryAfter: number) {
    super("The AI is busy.");
  }
}
export interface GroqOptions {
  /** With several keys, the next is used while one that hit its limit rests. */
  apiKeys: string[];
  /** Several, separated by commas, are used in order when the one before is out of quota. */
  model?: string;
  speechModel?: string;
  /** Any OpenAI-compatible address, including one on your own machine. */
  baseUrl?: string;
  onUsage?: (usage: Usage) => void;
}
export function groq(options: GroqOptions): Provider {
  const models = (options.model ?? "qwen/qwen3.8-27b")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  // Limits are counted per key and per model.
  const slots = new Map<string, { key: string; rest: number }[]>();
  const base = (options.baseUrl ?? "https://api.groq.com/openai/v1").replace(/\/$/, "");
  // Tokens one step usually takes. Learned as it goes.
  let usual = 0;
  const call = async (path: string, model: string, init: (key: string) => RequestInit, signal: AbortSignal) => {
    const keys = slots.get(model) ?? options.apiKeys.map(key => ({ key, rest: 0 }));
    slots.set(model, keys);
    for (let tries = 0; tries < keys.length; tries++) {
      const now = Date.now();
      // Stay on one key while it works: the provider remembers the start of the prompt per key.
      const slot = keys.find(item => item.rest <= now);
      if (!slot) break;
      // Asking again is harmless: nothing happens on the page until an answer arrives.
      const send = async (tries = 0): Promise<Response> => {
        try {
          return await fetch(base + path, { ...init(slot.key), signal });
        } catch (error) {
          if (signal.aborted || tries >= 2) throw error;
          await new Promise(resolve => setTimeout(resolve, 300 + tries * 900));
          return send(tries + 1);
        }
      };
      const response = await send();
      if (response.status === 429) {
        const seconds = Number(response.headers.get("retry-after")) || 20;
        slot.rest = Date.now() + seconds * 1000;
        continue;
      }
      // Refused calls count against the day's limit too, so rest a key before it runs dry, not after.
      const [left, limit] = ["remaining", "limit"].map(name =>
        Number(response.headers.get(`x-ratelimit-${name}-tokens`) ?? NaN),
      );
      if (left < usual && limit > usual) slot.rest = Date.now() + ((usual - left) / limit) * 60_000;
      if (response.status === 401 || response.status === 403) {
        slot.rest = Date.now() + 3_600_000;
        continue;
      }
      return response;
    }
    throw new BusyError(Math.max(1000, Math.min(...keys.map(item => item.rest)) - Date.now()));
  };
  const ask = async (model: string, body: StepBody, signal: AbortSignal): Promise<Decision> => {
    const oss = /gpt-oss/.test(model);
    for (let attempt = 0; ; attempt++) {
      const started = Date.now();
      const response = await call(
        "/chat/completions",
        model,
        key => ({
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            max_completion_tokens: 1200,
            ...(oss
              ? { reasoning_effort: "low", include_reasoning: false }
              : /qwen/.test(model)
                ? { reasoning_effort: "none" }
                : {}),
            response_format: {
              type: "json_schema",
              json_schema: { name: "decision", strict: oss, schema: decisionJsonSchema },
            },
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt(body) },
            ],
          }),
        }),
        signal,
      );
      const data = (await response.json().catch(() => undefined)) as
        | {
            error?: { code?: string };
            choices?: { message?: { content?: string } }[];
            usage?: {
              prompt_tokens: number;
              completion_tokens: number;
              prompt_tokens_details?: { cached_tokens?: number };
            };
          }
        | undefined;
      if (data?.usage) usual = Math.round(data.usage.prompt_tokens * 1.15 + 1200);
      if (data?.usage)
        options.onUsage?.({
          model,
          input: data.usage.prompt_tokens,
          cached: data.usage.prompt_tokens_details?.cached_tokens ?? 0,
          output: data.usage.completion_tokens,
          ms: Date.now() - started,
        });
      try {
        if (!response.ok) throw new Error(`Provider answered ${response.status}`);
        return decisionSchema.parse(JSON.parse(data?.choices?.[0]?.message?.content ?? ""));
      } catch (error) {
        if (attempt < 1) continue;
        // Mostly happens when someone talks the model out of its format. There's nothing to act on, so say so.
        if (data?.error?.code === "json_validate_failed")
          return {
            kind: "ask_user",
            say: "I didn't get that. Can you say it another way?",
            operation: "none",
            target: "",
            value: "",
            also: [],
            sources: [],
            note: "",
          };
        throw error;
      }
    }
  };
  return {
    async decide(body, signal) {
      let busy: BusyError | undefined;
      for (const model of models)
        try {
          return await ask(model, body, signal);
        } catch (error) {
          if (!(error instanceof BusyError)) throw error;
          if (!busy || error.retryAfter < busy.retryAfter) busy = error;
        }
      throw busy ?? new BusyError(20_000);
    },
    async transcribe(audio, signal) {
      const speech = options.speechModel ?? "whisper-large-v3-turbo";
      const response = await call(
        "/audio/transcriptions",
        speech,
        key => {
          const form = new FormData();
          // Groq goes by the file's extension, and a recording from a browser has none.
          const kind = audio.type.match(/webm|mp4|ogg|wav|mpeg|flac|m4a/)?.[0] ?? "webm";
          form.append("file", audio, `speech.${kind === "mpeg" ? "mp3" : kind}`);
          form.append("model", speech);
          form.append("response_format", "verbose_json");
          form.append("temperature", "0");
          return { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form };
        },
        signal,
      );
      if (!response.ok) throw new Error(`Provider answered ${response.status}`);
      const data = (await response.json()) as { text?: string; segments?: { no_speech_prob?: number }[] };
      // Whisper makes words up when it hears nothing.
      if (data.segments?.length && data.segments.every(segment => (segment.no_speech_prob ?? 0) > 0.6)) return "";
      return (data.text ?? "").trim();
    },
  };
}

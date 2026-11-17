import { planSchema, type VoiceOptions } from "@thevoice/core";
/** Automatically establishes and refreshes an HTTP-only voice session. */
export function voiceClient(endpoint = "/api/voice") {
  let pending: Promise<void> | undefined;
  let expires = 0;
  const session = async (signal: AbortSignal) => {
    if (Date.now() < expires) return;
    if (!pending) pending = (async () => {
      const response = await fetch(endpoint + "/session", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}", signal });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "The voice API is not ready. Check its server configuration.");
      }
      expires = Date.now() + 1800000;
    })().finally(() => { pending = undefined; });
    await pending;
  };
  const request = async (path: string, options: RequestInit, signal: AbortSignal) => {
    await session(signal);
    let response = await fetch(endpoint + path, { ...options, credentials: "same-origin", signal });
    if (response.status === 401) {
      expires = 0; await session(signal);
      response = await fetch(endpoint + path, { ...options, credentials: "same-origin", signal });
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "The voice request could not finish.");
    return result;
  };
  const planner: VoiceOptions["planner"] = async (input, signal) => planSchema.parse(await request("/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }, signal));
  const transcribe = async (audio: Blob, signal: AbortSignal) => {
    const form = new FormData(); form.append("audio", audio, "voice.webm");
    const result = await request("/transcribe", { method: "POST", body: form }, signal);
    if (typeof result.text !== "string" || !result.text.trim()) throw new Error("No speech detected. Try again.");
    return result.text;
  };
  return { planner, transcribe };
}

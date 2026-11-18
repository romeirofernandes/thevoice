import { planSchema, type VoiceOptions } from "@thevoice/core";
/** Automatically establishes and refreshes an HTTP-only voice session. */
export function voiceClient(endpoint = "/api/voice", hosted?: { release: string; token?: (signal: AbortSignal) => Promise<string> }) {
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
    if (hosted) {
      const headers = new Headers(options.headers);
      headers.set("X-Voice-Release", hosted.release);
      const token = await hosted.token?.(signal);
      if (token) headers.set("Authorization", "Bearer " + token);
      const response = await fetch(endpoint + path, { ...options, headers, credentials: "omit", signal });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The voice request could not finish.");
      return result;
    }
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


type IndexedRoute = { id: string; name: string; kind: string; description?: string };
/** Keep the live controls and retrieve only the most relevant indexed routes. */
export function indexedVoicePlanner(planner: VoiceOptions["planner"], index: readonly IndexedRoute[], knowledge: readonly string[] = []): VoiceOptions["planner"] {
  const labels = new Map(index.filter(entry => entry.kind === "route").map(entry => [
    entry.id,
    new Set((entry.name + " " + (entry.description ?? "")).toLowerCase().match(/[a-z0-9]+/g)),
  ]));
  return (input, signal) => {
    const terms = new Set(input.text.toLowerCase().match(/[a-z0-9]{3,}/g));
    const routes = input.snapshot.capabilities.filter(entry => labels.has(entry.id));
    const controls = input.snapshot.capabilities.filter(entry => !labels.has(entry.id));
    const score = (words?: ReadonlySet<string>) => [...terms].filter(term => words?.has(term)).length;
    const ranked = routes.map(route => ({ route, score: score(labels.get(route.id)) })).sort((a, b) => b.score - a.score);
    const relevant = ranked.slice(0, 24).map(entry => entry.route);
    const reference = knowledge.map(text => ({
      text, score: score(new Set(text.toLowerCase().match(/[a-z0-9]+/g))),
    })).filter(match => match.score > 0).sort((a, b) => b.score - a.score)
      .slice(0, 3).map(match => match.text).join("\n\n");
    return planner({ ...input, ...(reference ? { reference } : {}), snapshot: { ...input.snapshot, capabilities: [...relevant, ...controls].slice(0, 150) } }, signal);
  };
}

/** Proxy same-origin site requests to the Worker. */
export async function voiceGateway(request: Request) {
  const backend = process.env.VOICE_BACKEND_URL;
  if (!backend) return new Response("Voice backend is not configured.", { status: 503 });
  const incoming = new URL(request.url);
  if (incoming.pathname !== "/api/config" &&
    !["/api/voice/plan", "/api/voice/transcribe"].includes(incoming.pathname)) {
    return new Response(null, { status: 404 });
  }
  const upstream = new URL(incoming.pathname + incoming.search, backend);
  const headers = new Headers();
  for (const name of ["content-type", "cookie", "origin"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > 12020000) {
          await reader.cancel();
          return new Response("Request too large.", { status: 413 });
        }
        chunks.push(value);
      }
    }
    const response = await fetch(upstream, {
      method: request.method, headers,
      body: reader ? Buffer.concat(chunks) : undefined,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(55000)]),
      redirect: "manual",
    });
    const outgoing = new Headers({ "Cache-Control": "no-store" });
    for (const name of ["content-type", "location"]) {
      const value = response.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    for (const cookie of response.headers.getSetCookie()) outgoing.append("set-cookie", cookie);
    return new Response(response.body, { status: response.status, headers: outgoing });
  } catch {
    return new Response("Voice backend unavailable.", { status: 502 });
  }
}

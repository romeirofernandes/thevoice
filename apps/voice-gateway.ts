import type { IncomingMessage, ServerResponse } from "node:http";
/** Same-origin gateway: secrets and backend URL stay out of the client bundle. */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const backend = process.env.VOICE_BACKEND_URL;
  if (!backend) { res.writeHead(503).end("Voice backend is not configured."); return; }
  const incoming = new URL(req.url!, "https://frontend.invalid");
  if (!incoming.pathname.startsWith("/api/platform/") && incoming.pathname !== "/api/config" && !["/api/voice/plan", "/api/voice/transcribe"].includes(incoming.pathname)) { res.writeHead(404).end(); return; }
  const upstream = new URL(incoming.pathname + incoming.search, backend);
  const project = incoming.searchParams.get("id");
  if (incoming.pathname === "/api/platform/projects" && project) {
    if (!/^[a-f0-9-]{36}$/.test(project)) { res.writeHead(400).end("Invalid project ID."); return; }
    upstream.pathname += "/" + project;
    if (incoming.searchParams.get("operation") === "rotate") upstream.pathname += "/rotate";
    upstream.search = "";
  }
  const headers = new Headers();
  for (const name of ["content-type", "cookie", "origin"]) {
    const value = req.headers[name]; if (typeof value === "string") headers.set(name, value);
  }
  const chunks: Buffer[] = []; let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > 12020000) { res.writeHead(413).end("Request too large."); return; }
    chunks.push(part);
  }
  try {
    const response = await fetch(upstream, {
      method: req.method, headers,
      body: ["GET", "HEAD"].includes(req.method!) ? undefined : Buffer.concat(chunks),
      signal: AbortSignal.timeout(55000), redirect: "manual",
    });
    res.statusCode = response.status;
    for (const name of ["content-type", "cache-control", "location"]) { const value = response.headers.get(name); if (value) res.setHeader(name, value); }
    const cookies = response.headers.getSetCookie(); if (cookies.length) res.setHeader("set-cookie", cookies);
    res.setHeader("cache-control", "no-store");
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(502).end("Voice backend unavailable."); }
}

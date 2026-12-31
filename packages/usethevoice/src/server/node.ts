import type { IncomingMessage, ServerResponse } from "node:http";
/** Use the handler with Express, Connect or node:http. Mount it before any body parser. */
export function toNode(handler: (request: Request) => Promise<Response>) {
  return async (req: IncomingMessage & { originalUrl?: string }, res: ServerResponse) => {
    const abort = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) abort.abort();
    });
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 7_000_000) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk as Buffer);
    }
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers))
      if (value && !name.startsWith(":")) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    const response = await handler(
      new Request(`http://${req.headers.host ?? "localhost"}${req.originalUrl ?? req.url}`, {
        method: req.method,
        headers,
        body: ["GET", "HEAD"].includes(req.method ?? "GET") ? undefined : Buffer.concat(chunks),
        signal: abort.signal,
      }),
    );
    if (res.destroyed) return;
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()));
  };
}

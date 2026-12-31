import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";
import { voiceFromEnv } from "../server/index.js";
import { toNode } from "../server/node.js";
import { readText, writeMap } from "./scan.js";

export interface VoicePluginOptions {
  /** The module that starts your app. Found from index.html when left out. */
  entry?: string;
  /** Add the widget for you. Set false to place <Voice /> or your own interface yourself. */
  widget?: boolean;
  endpoint?: string;
}
type Next = () => void;
interface Server {
  config: { root: string };
  watcher?: { on(event: string, listener: (file: string) => void): void };
  middlewares: { use(path: string, handler: (req: IncomingMessage, res: ServerResponse, next: Next) => void): void };
}
const id = "virtual:usethevoice",
  resolved = "\0" + id;

/** Adds the widget, keeps the map up to date, and answers /api/voice while you develop. */
export default function voice(options: VoicePluginOptions = {}) {
  let root = process.cwd(),
    entry = "",
    serving = false;
  const api = () => {
    const local: Record<string, string | undefined> = { ...process.env };
    for (const name of [".env", ".env.local"]) {
      const file = path.join(root, name);
      if (existsSync(file)) Object.assign(local, parseEnv(readFileSync(file, "utf8")));
    }
    local.VOICE_SESSION_SECRET ??= randomBytes(32).toString("hex");
    // Development runs on this machine for one person.
    return toNode(voiceFromEnv(local, serving ? { limits: { perMinute: 120, perDay: 5000, sitePerDay: 20_000 } } : {}));
  };
  const attach = (server: Server) => {
    let handler: ReturnType<typeof toNode> | undefined;
    server.middlewares.use(
      options.endpoint ?? "/api/voice",
      (req, res) => void (handler ??= api())(req, res).catch(() => res.destroy()),
    );
  };
  return {
    name: "usethevoice",
    enforce: "pre" as const,
    async configResolved(config: { root: string; command: string }) {
      root = config.root;
      serving = config.command === "serve";
      const html = await readText(path.join(root, "index.html"));
      let source =
        options.entry ??
        html?.match(/<script[^>]+type=["']module["'][^>]*src=["']([^"']+)["']/)?.[1] ??
        html?.match(/<script[^>]+src=["']([^"']+)["'][^>]*type=["']module["']/)?.[1];
      // Some templates fill the script name in later.
      if (!source || /[<%{]/.test(source))
        source = ["src/main.tsx", "src/main.jsx", "src/index.tsx", "src/index.jsx", "src/main.ts", "src/main.js"].find(
          file => existsSync(path.join(root, file)),
        );
      entry = source ? path.join(root, source).replaceAll("\\", "/") : "";
      if (!entry && options.widget !== false)
        throw new Error('usethevoice: no entry module found in index.html. Pass voice({ entry: "src/main.tsx" }).');
    },
    async buildStart() {
      await writeMap(root);
    },
    configureServer(server: Server) {
      attach(server);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const refresh = (file: string) => {
        if (!/\.([jt]sx?|vue|svelte)$|voice\.(overrides\.json|notes\.md)$/.test(file) || /node_modules/.test(file))
          return;
        clearTimeout(timer);
        timer = setTimeout(() => void writeMap(root).catch(error => console.error("usethevoice:", error.message)), 400);
      };
      for (const event of ["add", "change", "unlink"]) server.watcher?.on(event, refresh);
    },
    configurePreviewServer(server: Server) {
      attach(server);
    },
    resolveId(source: string) {
      return source === id ? resolved : undefined;
    },
    load(source: string) {
      if (source !== resolved) return undefined;
      const at = (name: string) => JSON.stringify(path.join(root, name).replaceAll("\\", "/"));
      const custom = ["voice.config.tsx", "voice.config.ts", "voice.config.jsx", "voice.config.js"].find(name =>
        existsSync(path.join(root, name)),
      );
      const flows = existsSync(path.join(root, "voice.flows.json"));
      return [
        `import { mountVoice } from "usethevoice";`,
        `import "usethevoice/styles.css";`,
        `import map from ${at("voice.map.json")};`,
        flows ? `import flows from ${at("voice.flows.json")};` : "const flows = [];",
        custom ? `import config from ${at(custom)};` : "const config = {};",
        `const start = () => mountVoice({ map, flows, ${options.endpoint ? `endpoint: ${JSON.stringify(options.endpoint)}, ` : ""}...config });`,
        `if (document.body) start(); else addEventListener("DOMContentLoaded", start);`,
      ].join("\n");
    },
    transform(code: string, file: string) {
      if (options.widget === false || !entry || file.split("?")[0] !== entry) return undefined;
      return { code: `${code}\nimport "${id}";\n`, map: null };
    },
  };
}
export { voice };

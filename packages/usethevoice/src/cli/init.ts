import { promises as fs } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import path from "node:path";
import ts from "typescript";
import { readText } from "./scan.js";

export interface Change { file: string; content: string; previous?: string; note: string }
export interface Plan { kind: "vite" | "next"; changes: Change[]; needsKey: boolean; host: "vercel" | "cloudflare" | "" }
export class SetupError extends Error {}

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : /\.m?js$/.test(file) ? ts.ScriptKind.JSX : ts.ScriptKind.TS);
function find<T extends ts.Node>(node: ts.Node, test: (node: ts.Node) => node is T): T | undefined {
  if (test(node)) return node;
  let found: T | undefined;
  ts.forEachChild(node, child => { found ??= find(child, test); });
  return found;
}
function findAll<T extends ts.Node>(node: ts.Node, test: (node: ts.Node) => node is T, found: T[] = []): T[] {
  if (test(node)) found.push(node);
  ts.forEachChild(node, child => { findAll(child, test, found); });
  return found;
}
const importAfter = (source: ts.SourceFile) => {
  const last = source.statements.filter(ts.isImportDeclaration).at(-1);
  if (last) return last.end;
  const first = source.statements[0];
  return first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) ? first.end : 0;
};
const insert = (text: string, at: number, line: string) => at ? `${text.slice(0, at)}\n${line}${text.slice(at)}` : `${line}\n${text}`;

/** Works out every edit before writing any, so a project it can't handle is left untouched. */
export async function plan(root: string): Promise<Plan> {
  const read = (file: string) => readText(path.join(root, file));
  const manifest = await read("package.json");
  if (!manifest) throw new SetupError("There's no package.json here. Run this inside your project.");
  const pkg = JSON.parse(manifest) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; scripts?: Record<string, string> };
  const dependencies = { ...pkg.devDependencies, ...pkg.dependencies };
  if (!dependencies.react) throw new SetupError("This needs React 18 or newer, and I couldn't find it in package.json.");
  const major = Number(dependencies.react.match(/\d+/)?.[0] ?? 19);
  if (major < 18) throw new SetupError(`This needs React 18 or newer. This project uses ${dependencies.react}.`);
  const changes: Change[] = [];
  const exists = (file: string) => fs.stat(path.join(root, file)).then(() => true, () => false);
  const host = await exists("vercel.json") || await exists(".vercel") ? "vercel" as const : await exists("wrangler.toml") || await exists("wrangler.jsonc") || await exists("wrangler.json") ? "cloudflare" as const : "" as const;
  const kind = dependencies.next ? "next" as const : "vite" as const;

  if (kind === "next") {
    const base = await exists("src/app") ? "src/" : await exists("app") ? "" : undefined;
    if (base === undefined) throw new SetupError("This sets up the Next.js App Router. This project uses the older pages folder, so follow the manual steps in the README.");
    const layoutFile = (await Promise.all(["tsx", "jsx", "js"].map(async ext => await exists(`${base}app/layout.${ext}`) ? `${base}app/layout.${ext}` : ""))).find(Boolean);
    if (!layoutFile) throw new SetupError(`I couldn't find ${base}app/layout.tsx.`);
    const typed = layoutFile.endsWith("tsx");
    const layerFile = `${base}app/voice-layer.${typed ? "tsx" : "jsx"}`;
    const layer = `"use client";
import { useRouter } from "next/navigation";
import { Voice } from "usethevoice";
import "usethevoice/styles.css";
import map from "${base ? "../../" : "../"}voice.map.json";

export function VoiceLayer() {
  const router = useRouter();
  return <Voice map={map${typed ? ' as import("usethevoice").SiteMap' : ""}} navigate={path => router.push(path)} />;
}
`;
    if (!await read(layerFile)) changes.push({ file: layerFile, content: layer, note: "the widget" });
    const text = (await read(layoutFile))!;
    if (!text.includes("<VoiceLayer")) {
      const source = parse(layoutFile, text);
      const bodies = findAll(source, (node): node is ts.JsxElement => ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "body");
      // Some layouts return an empty page in one case. The real one holds the children.
      const body = bodies.find(node => /\bchildren\b/.test(node.getText(source))) ?? bodies[0];
      if (!body) throw new SetupError(`I couldn't find <body> in ${layoutFile}. Add <VoiceLayer /> from ./voice-layer yourself.`);
      const at = body.closingElement.getStart(source);
      const indent = text.slice(text.lastIndexOf("\n", at) + 1, at).match(/^\s*/)![0];
      const own = /^\s*$/.test(text.slice(text.lastIndexOf("\n", at) + 1, at));
      const placed = own ? text.slice(0, at) + "  <VoiceLayer />\n" + indent + text.slice(at) : text.slice(0, at) + "<VoiceLayer />" + text.slice(at);
      changes.push({ file: layoutFile, content: insert(placed, importAfter(source), 'import { VoiceLayer } from "./voice-layer";'), previous: text, note: "adds the widget before </body>" });
    }
    const route = `${base}app/api/voice/[step]/route.${typed ? "ts" : "js"}`;
    if (!await read(route)) changes.push({ file: route, content: `import { voiceFromEnv } from "usethevoice/server";\n\nexport const POST = voiceFromEnv();\n`, note: "keeps your key on the server" });
    if (pkg.scripts?.build && !pkg.scripts.build.includes("usethevoice scan")) {
      const line = `"build": ${JSON.stringify(pkg.scripts.build)}`;
      if (manifest.includes(line)) changes.push({ file: "package.json", content: manifest.replace(line, () => `"build": ${JSON.stringify(`usethevoice scan && ${pkg.scripts!.build}`)}`), previous: manifest, note: "refreshes the map on each build" });
    }
  } else {
    const file = (await Promise.all(["ts", "js", "mts", "mjs"].map(async ext => await exists(`vite.config.${ext}`) ? `vite.config.${ext}` : ""))).find(Boolean);
    if (!file) throw new SetupError("I couldn't find Vite or Next.js here. The README has manual steps for other setups.");
    if (!await exists("index.html")) throw new SetupError("I couldn't find index.html next to the Vite config.");
    const text = (await read(file))!;
    if (!text.includes("usethevoice/vite")) {
      const source = parse(file, text);
      const plugins = find(source, (node): node is ts.PropertyAssignment => ts.isPropertyAssignment(node) && node.name.getText(source) === "plugins" && ts.isArrayLiteralExpression(node.initializer));
      if (!plugins) throw new SetupError(`I couldn't find a plugins list in ${file}. Add voice() from "usethevoice/vite" to it yourself.`);
      const list = plugins.initializer as ts.ArrayLiteralExpression;
      const at = list.getStart(source) + 1;
      const name = /\bvoice\b/.test(text) ? "theVoice" : "voice";
      const multiline = list.elements.length && text.slice(at, list.elements[0].getStart(source)).match(/\n[ \t]*/)?.[0];
      const placed = text.slice(0, at) + (multiline ? `${multiline}${name}(),` : `${name}()${list.elements.length ? ", " : ""}`) + text.slice(at);
      changes.push({ file, content: insert(placed, importAfter(source), `import ${name} from "usethevoice/vite";`), previous: text, note: "adds the widget and the local API" });
    }
    if (host === "vercel" && !await read("api/voice/[step].js")) {
      changes.push({ file: "api/voice/[step].js", content: `import { voiceFromEnv } from "usethevoice/server";\n\nexport const POST = voiceFromEnv();\n`, note: "keeps your key on the server" });
      const old = await read("vercel.json");
      if (old) {
        const config = JSON.parse(old) as { rewrites?: { source: string; destination: string }[] };
        // A catch-all sends every address to index.html, the API included.
        const rules = config.rewrites?.map(rule => /^\/\(\.\*\)$|^\/:path\*$/.test(rule.source) ? { ...rule, source: "/((?!api/).*)" } : rule);
        if (rules && JSON.stringify(rules) !== JSON.stringify(config.rewrites)) changes.push({ file: "vercel.json", content: JSON.stringify({ ...config, rewrites: rules }, null, 2) + "\n", previous: old, note: "lets /api through your catch-all" });
      }
    }
    if (host === "cloudflare" && !await read("functions/api/voice/[[step]].js")) changes.push({ file: "functions/api/voice/[[step]].js", content: `import { d1Store, voiceFromEnv } from "usethevoice/server";

let handler;
export const onRequestPost = ({ request, env }) => {
  handler ??= voiceFromEnv(env, {
    clientIp: request => request.headers.get("cf-connecting-ip"),
    ...(env.DB ? { store: d1Store(env.DB) } : {}),
  });
  return handler(request);
};
`, note: "keeps your key on the server" });
  }
  if (!await read("voice.notes.md")) changes.push({ file: "voice.notes.md", content: "<!--\nWrite what your site is, who it's for and what it costs, in plain words.\nIt answers questions from this and from the page. Leave a blank line between topics.\nEverything here can be read by visitors.\n-->\n", note: "your facts for questions" });
  const env = await read(".env.local"), values = { ...parseEnv(await read(".env") ?? ""), ...parseEnv(env ?? "") };
  if (!values.VOICE_SESSION_SECRET) changes.push({ file: ".env.local", content: `${env ? env.replace(/\n*$/, "\n") : ""}VOICE_SESSION_SECRET=${randomBytes(32).toString("hex")}\n`, previous: env, note: "signs visitor sessions" });
  const ignore = await read(".gitignore") ?? "";
  if (!ignore.split(/\r?\n/).some(line => /^(\/?\.env(\.local|\*|\.\*(local)?|\*\.local)?|\*\.local)$/.test(line.trim()))) changes.push({ file: ".gitignore", content: `${ignore ? ignore.replace(/\n*$/, "\n") : ""}.env.local\n`, previous: ignore || undefined, note: "keeps your key out of git" });
  return { kind, changes, needsKey: !values.GROQ_API_KEY && !values.GROQ_API_KEYS && !process.env.GROQ_API_KEY && !process.env.GROQ_API_KEYS, host };
}
export async function apply(root: string, changes: Change[]) {
  for (const change of changes) if (await readText(path.join(root, change.file)) !== change.previous) throw new SetupError(`${change.file} changed while I was working. Nothing was written.`);
  for (const change of changes) {
    const file = path.join(root, change.file);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, change.content, change.file === ".env.local" ? { mode: 0o600 } : undefined);
    if (change.file === ".env.local") await fs.chmod(file, 0o600);
  }
}
export async function saveKey(root: string, key: string) {
  const file = path.join(root, ".env.local");
  const text = await readText(file) ?? "";
  await fs.writeFile(file, `${text ? text.replace(/\n*$/, "\n") : ""}GROQ_API_KEY=${key}\n`, { mode: 0o600 });
  await fs.chmod(file, 0o600);
}

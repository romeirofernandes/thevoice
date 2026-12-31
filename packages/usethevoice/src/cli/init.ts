import { promises as fs } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import path from "node:path";
import ts from "typescript";
import { readText } from "./scan.js";

export type Kind = "vite" | "next" | "sveltekit" | "nuxt";
export interface Change {
  file: string;
  content: string;
  previous?: string;
  note: string;
}
export interface Plan {
  kind: Kind;
  changes: Change[];
  needsKey: boolean;
  envFile: string;
  extra: string[];
  host: "vercel" | "cloudflare" | "";
}
export class SetupError extends Error {}

const parse = (file: string, text: string) =>
  ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    /x$/.test(file) ? ts.ScriptKind.TSX : /\.m?js$/.test(file) ? ts.ScriptKind.JSX : ts.ScriptKind.TS,
  );
function find<T extends ts.Node>(node: ts.Node, test: (node: ts.Node) => node is T): T | undefined {
  if (test(node)) return node;
  let found: T | undefined;
  ts.forEachChild(node, child => {
    found ??= find(child, test);
  });
  return found;
}
function findAll<T extends ts.Node>(node: ts.Node, test: (node: ts.Node) => node is T, found: T[] = []): T[] {
  if (test(node)) found.push(node);
  ts.forEachChild(node, child => {
    findAll(child, test, found);
  });
  return found;
}
const importAfter = (source: ts.SourceFile) => {
  const last = source.statements.filter(ts.isImportDeclaration).at(-1);
  if (last) return last.end;
  const first = source.statements[0];
  return first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) ? first.end : 0;
};
const insert = (text: string, at: number, line: string) =>
  at ? `${text.slice(0, at)}\n${line}${text.slice(at)}` : `${line}\n${text}`;

const byHand = "The manual steps are at https://usethevoice.pages.dev/docs#by-hand";
type Manifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
};
const there = (file: string) =>
  fs.stat(file).then(
    () => true,
    () => false,
  );
async function detect(root: string): Promise<Kind | undefined> {
  const text = await readText(path.join(root, "package.json"));
  if (!text) return undefined;
  let pkg: Manifest;
  try {
    pkg = JSON.parse(text) as Manifest;
  } catch {
    return undefined;
  }
  const has = { ...pkg.devDependencies, ...pkg.dependencies };
  if (has.next)
    return (await there(path.join(root, "app"))) ||
      (await there(path.join(root, "src/app"))) ||
      (await there(path.join(root, "pages"))) ||
      (await there(path.join(root, "src/pages")))
      ? "next"
      : undefined;
  if (has.nuxt) return "nuxt";
  if (has["@sveltejs/kit"]) return "sveltekit";
  for (const ext of ["ts", "js", "mts", "mjs"])
    if (await there(path.join(root, `vite.config.${ext}`)))
      return (await there(path.join(root, "index.html"))) ? "vite" : undefined;
  return undefined;
}
/** The apps in a repo that keeps its frontend in a folder. The folder itself comes back alone if it is one. */
export async function findApps(root: string): Promise<{ folder: string; kind: Kind }[]> {
  const own = await detect(root);
  if (own) return [{ folder: "", kind: own }];
  const found: { folder: string; kind: Kind }[] = [];
  const look = async (folder: string, depth: number): Promise<void> => {
    for (const entry of await fs.readdir(path.join(root, folder), { withFileTypes: true }).catch(() => [])) {
      if (!entry.isDirectory() || /^(\.|node_modules$|dist$|build$|out$|vendor$|coverage$)/.test(entry.name)) continue;
      const next = folder ? `${folder}/${entry.name}` : entry.name;
      const kind = await detect(path.join(root, next));
      if (kind) found.push({ folder: next, kind });
      else if (depth < 3) await look(next, depth + 1);
    }
  };
  await look("", 1);
  return found.sort((a, b) => a.folder.localeCompare(b.folder));
}

/** Works out every edit before writing any, so a project it can't handle is left untouched. */
export async function plan(root: string): Promise<Plan> {
  const read = (file: string) => readText(path.join(root, file));
  const manifest = await read("package.json");
  if (!manifest) throw new SetupError("There's no package.json here. Run this inside your project.");
  const pkg = JSON.parse(manifest) as Manifest;
  const dependencies = { ...pkg.devDependencies, ...pkg.dependencies };
  if (dependencies.react && Number(dependencies.react.match(/\d+/)?.[0] ?? 19) < 18)
    throw new SetupError(`This needs React 18 or newer. This project uses ${dependencies.react}.`);
  const changes: Change[] = [];
  const exists = (file: string) => there(path.join(root, file));
  const host =
    (await exists("vercel.json")) || (await exists(".vercel"))
      ? ("vercel" as const)
      : (await exists("wrangler.toml")) || (await exists("wrangler.jsonc")) || (await exists("wrangler.json"))
        ? ("cloudflare" as const)
        : ("" as const);
  const kind: Kind = dependencies.next
    ? "next"
    : dependencies.nuxt
      ? "nuxt"
      : dependencies["@sveltejs/kit"]
        ? "sveltekit"
        : "vite";
  // The widget is built with React and mounts on its own, so other apps get React next to theirs.
  const extra = [!dependencies.react && "react@19", !dependencies["react-dom"] && "react-dom@19"].filter(
    item => typeof item === "string",
  );
  const typed = await exists("tsconfig.json");
  const ext = typed ? "ts" : "js";
  const envFile = kind === "nuxt" ? ".env" : ".env.local"; // Nuxt only reads .env.
  const refresh = () => {
    if (!pkg.scripts?.build || pkg.scripts.build.includes("usethevoice scan")) return;
    const line = `"build": ${JSON.stringify(pkg.scripts.build)}`;
    if (manifest.includes(line))
      changes.push({
        file: "package.json",
        content: manifest.replace(
          line,
          () => `"build": ${JSON.stringify(`usethevoice scan && ${pkg.scripts!.build}`)}`,
        ),
        previous: manifest,
        note: "refreshes the map on each build",
      });
  };

  const configFile = async () =>
    (
      await Promise.all(
        ["ts", "js", "mts", "mjs"].map(async kind =>
          (await exists(`vite.config.${kind}`)) ? `vite.config.${kind}` : "",
        ),
      )
    ).find(Boolean);
  const usePlugin = async (file: string, options: string, note: string) => {
    const text = (await read(file))!;
    if (!text.includes("usethevoice/vite")) {
      const source = parse(file, text);
      // Not the plugins of something inside the config, like esbuild's or a worker's.
      const inner = (node: ts.Node): boolean =>
        !!node.parent && (ts.isPropertyAssignment(node.parent) || inner(node.parent));
      const plugins = find(
        source,
        (node): node is ts.PropertyAssignment =>
          ts.isPropertyAssignment(node) &&
          node.name.getText(source) === "plugins" &&
          ts.isArrayLiteralExpression(node.initializer) &&
          !inner(node),
      );
      if (!plugins)
        throw new SetupError(
          `I couldn't find a plugins list in ${file}. Add voice() from "usethevoice/vite" to it yourself.`,
        );
      const list = plugins.initializer as ts.ArrayLiteralExpression;
      const at = list.getStart(source) + 1;
      const name = /\bvoice\b/.test(text) ? "theVoice" : "voice";
      const multiline =
        list.elements.length && text.slice(at, list.elements[0].getStart(source)).match(/\n[ \t]*/)?.[0];
      const placed =
        text.slice(0, at) +
        (multiline ? `${multiline}${name}(${options}),` : `${name}(${options})${list.elements.length ? ", " : ""}`) +
        text.slice(at);
      changes.push({
        file,
        content: insert(placed, importAfter(source), `import ${name} from "usethevoice/vite";`),
        previous: text,
        note,
      });
    }
  };

  if (kind === "next") {
    const base = (await exists("src/app")) ? "src/" : (await exists("app")) ? "" : undefined;
    if (base === undefined)
      throw new SetupError("This sets up the Next.js App Router. This project uses the older pages folder. " + byHand);
    const layoutFile = (
      await Promise.all(
        ["tsx", "jsx", "js"].map(async ext =>
          (await exists(`${base}app/layout.${ext}`)) ? `${base}app/layout.${ext}` : "",
        ),
      )
    ).find(Boolean);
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
    if (!(await read(layerFile))) changes.push({ file: layerFile, content: layer, note: "the widget" });
    const text = (await read(layoutFile))!;
    if (!text.includes("<VoiceLayer")) {
      const source = parse(layoutFile, text);
      const bodies = findAll(
        source,
        (node): node is ts.JsxElement =>
          ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "body",
      );
      // Some layouts return an empty page in one case. The real one holds the children.
      const body = bodies.find(node => /\bchildren\b/.test(node.getText(source))) ?? bodies[0];
      if (!body)
        throw new SetupError(
          `I couldn't find <body> in ${layoutFile}. Add <VoiceLayer /> from ./voice-layer yourself.`,
        );
      const at = body.closingElement.getStart(source);
      const indent = text.slice(text.lastIndexOf("\n", at) + 1, at).match(/^\s*/)![0];
      const own = /^\s*$/.test(text.slice(text.lastIndexOf("\n", at) + 1, at));
      const placed = own
        ? text.slice(0, at) + "  <VoiceLayer />\n" + indent + text.slice(at)
        : text.slice(0, at) + "<VoiceLayer />" + text.slice(at);
      changes.push({
        file: layoutFile,
        content: insert(placed, importAfter(source), 'import { VoiceLayer } from "./voice-layer";'),
        previous: text,
        note: "adds the widget before </body>",
      });
    }
    const route = `${base}app/api/voice/[step]/route.${typed ? "ts" : "js"}`;
    if (!(await read(route)))
      changes.push({
        file: route,
        content: `import { voiceFromEnv } from "usethevoice/server";\n\nexport const POST = voiceFromEnv();\n`,
        note: "keeps your key on the server",
      });
    refresh();
  } else if (kind === "sveltekit") {
    const hooks = (await exists("src/hooks.client.js")) ? "src/hooks.client.js" : `src/hooks.client.${ext}`;
    const old = await read(hooks);
    if (!old?.includes("mountVoice")) {
      const head = `import { goto } from "$app/navigation";\nimport { mountVoice } from "usethevoice";\nimport "usethevoice/styles.css";\nimport map from "../voice.map.json";\n`;
      if (old && /\b(goto|map)\b/.test(old)) throw new SetupError(`${hooks} already uses the names I need. ${byHand}`);
      changes.push({
        file: hooks,
        content: `${head}\nmountVoice({ map${typed ? ': map as import("usethevoice").SiteMap' : ""}, navigate: path => goto(path) });\n${old ? `\n${old}` : ""}`,
        previous: old,
        note: "the widget",
      });
    }
    const file = await configFile();
    if (!file) throw new SetupError(`I couldn't find vite.config.js. ${byHand}`);
    await usePlugin(file, "{ widget: false }", "answers /api/voice while you develop");
    const route = `src/routes/api/voice/[step]/+server.${ext}`;
    if (!(await read(route)))
      changes.push({
        file: route,
        content: `import { voiceFromEnv } from "usethevoice/server";\n\nlet handler${typed ? ": ReturnType<typeof voiceFromEnv> | undefined" : ""};\n// Cloudflare hands the variables over with each request. Everywhere else they're in process.env.\nexport const POST = ({ request, platform }${typed ? ": { request: Request; platform?: { env?: Record<string, string> } }" : ""}) => (handler ??= voiceFromEnv(platform?.env))(request);\n`,
        note: "keeps your key on the server",
      });
  } else if (kind === "nuxt") {
    const base = (await exists("app")) ? "app/" : "";
    const plugin = `${base}plugins/voice.client.${ext}`;
    if (!(await read(plugin)))
      changes.push({
        file: plugin,
        content: `import { mountVoice } from "usethevoice";\nimport "usethevoice/styles.css";\nimport map from "${base ? "../../" : "../"}voice.map.json";\n\nexport default defineNuxtPlugin(() => {\n  mountVoice({ map${typed ? ': map as import("usethevoice").SiteMap' : ""}, navigate: async path => { await navigateTo(path); } });\n});\n`,
        note: "the widget",
      });
    const route = `server/api/voice/[step].post.${ext}`;
    if (!(await read(route)))
      changes.push({
        file: route,
        content: `import { voiceFromEnv } from "usethevoice/server";\n\nlet handler${typed ? ": ReturnType<typeof voiceFromEnv> | undefined" : ""};\nexport default defineEventHandler(event => (handler ??= voiceFromEnv())(toWebRequest(event)));\n`,
        note: "keeps your key on the server",
      });
    refresh();
  } else {
    const file = await configFile();
    if (!file) throw new SetupError(`I couldn't find Vite, Next.js, SvelteKit or Nuxt here. ${byHand}`);
    if (!(await exists("index.html")))
      throw new SetupError(
        `I couldn't find index.html next to the Vite config, so this framework needs a few lines by hand. ${byHand}`,
      );
    await usePlugin(file, "", "adds the widget and the local API");
    if (host === "vercel" && !(await read("api/voice/[step].js"))) {
      changes.push({
        file: "api/voice/[step].js",
        content: `import { voiceFromEnv } from "usethevoice/server";\n\nexport const POST = voiceFromEnv();\n`,
        note: "keeps your key on the server",
      });
      const old = await read("vercel.json");
      if (old) {
        const config = JSON.parse(old) as { rewrites?: { source: string; destination: string }[] };
        // A catch-all sends every address to index.html, the API included.
        const rules = config.rewrites?.map(rule =>
          /^\/\(\.\*\)$|^\/:path\*$/.test(rule.source) ? { ...rule, source: "/((?!api/).*)" } : rule,
        );
        if (rules && JSON.stringify(rules) !== JSON.stringify(config.rewrites))
          changes.push({
            file: "vercel.json",
            content: JSON.stringify({ ...config, rewrites: rules }, null, 2) + "\n",
            previous: old,
            note: "lets /api through your catch-all",
          });
      }
    }
    if (host === "cloudflare" && !(await read("functions/api/voice/[[step]].js")))
      changes.push({
        file: "functions/api/voice/[[step]].js",
        content: `import { d1Activity, d1Store, voiceFromEnv } from "usethevoice/server";

let handler;
export const onRequestPost = ({ request, env }) => {
  handler ??= voiceFromEnv(env, {
    clientIp: request => request.headers.get("cf-connecting-ip"),
    ...(env.DB ? { store: d1Store(env.DB), onActivity: d1Activity(env.DB) } : {}),
  });
  return handler(request);
};
`,
        note: "keeps your key on the server",
      });
  }
  if (!(await read("voice.notes.md")))
    changes.push({
      file: "voice.notes.md",
      content:
        "<!--\nWrite what your site is, who it's for and what it costs, in plain words.\nIt answers questions from this and from the page. Leave a blank line between topics.\nEverything here can be read by visitors.\n-->\n",
      note: "your facts for questions",
    });
  const env = await read(envFile),
    values = { ...parseEnv((await read(".env")) ?? ""), ...parseEnv(envFile === ".env" ? "" : (env ?? "")) };
  if (!values.VOICE_SESSION_SECRET)
    changes.push({
      file: envFile,
      content: `${env ? env.replace(/\n*$/, "\n") : ""}VOICE_SESSION_SECRET=${randomBytes(32).toString("hex")}\n`,
      previous: env,
      note: "signs visitor sessions",
    });
  const ignored = await read(".gitignore"),
    ignore = ignored ?? "";
  const hides = envFile === ".env" ? /^\/?\.env\*?$/ : /^(\/?\.env(\.local|\*|\.\*(local)?|\*\.local)|\*\.local)$/;
  if (!ignore.split(/\r?\n/).some(line => hides.test(line.trim())))
    changes.push({
      file: ".gitignore",
      content: `${ignore ? ignore.replace(/\n*$/, "\n") : ""}${envFile}\n`,
      previous: ignored,
      note: "keeps your key out of git",
    });
  return {
    kind,
    changes,
    envFile,
    extra,
    needsKey: !values.GROQ_API_KEY && !values.GROQ_API_KEYS && !process.env.GROQ_API_KEY && !process.env.GROQ_API_KEYS,
    host,
  };
}
export async function apply(root: string, changes: Change[]) {
  for (const change of changes)
    if ((await readText(path.join(root, change.file))) !== change.previous)
      throw new SetupError(`${change.file} changed while I was working. Nothing was written.`);
  for (const change of changes) {
    const file = path.join(root, change.file);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, change.content, /^\.env/.test(change.file) ? { mode: 0o600 } : undefined);
    if (/^\.env/.test(change.file)) await fs.chmod(file, 0o600);
  }
}
export async function saveKey(root: string, key: string, envFile = ".env.local") {
  const file = path.join(root, envFile);
  const text = (await readText(file)) ?? "";
  await fs.writeFile(file, `${text ? text.replace(/\n*$/, "\n") : ""}GROQ_API_KEY=${key}\n`, { mode: 0o600 });
  await fs.chmod(file, 0o600);
}

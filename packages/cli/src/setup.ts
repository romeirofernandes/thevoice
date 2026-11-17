import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import ts from "typescript";
export interface Change { file: string; content: string; previous?: string }
async function read(root: string, file: string) { try { return await fs.readFile(path.join(root, file), "utf8"); } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; } }
function parse(file: string, text: string) { return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /tsx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JSX); }
function first<T extends ts.Node>(source: ts.Node, predicate: (node: ts.Node) => node is T): T | undefined {
  if (predicate(source)) return source;
  let found: T | undefined;
  ts.forEachChild(source, node => { if (!found) found = first(node, predicate); }); return found;
}
export async function setupPlan(root: string, policy: string, repair: boolean) {
  const pkg = JSON.parse((await read(root, "package.json"))!);
  const next = Boolean(pkg.dependencies?.next || pkg.devDependencies?.next);
  const sourceDirectory = await fs.stat(path.join(root, "src")).then(s => s.isDirectory()).catch(() => false);
  const base = sourceDirectory ? "src/" : "";
  const js = Boolean(await read(root, "jsconfig.json")) || Boolean(await read(root, `${base}main.jsx`)) && !await read(root, "tsconfig.json");
  const extension = js ? "jsx" : "tsx";
  const folder = `${base}voice`;
  const changes: Change[] = [];
  const remove: string[] = [];
  const existingConfig = await read(root, "voice.config.json");
  if (existingConfig && !repair) throw new Error("Voice is already configured. Run thevoice repair to complete or repair its integration.");
  let routerMounted = false;
  let mount: { file: string; text: string; node: ts.JsxElement | ts.JsxSelfClosingElement; router: boolean } | undefined;
  const candidates = next ? [`${base}app/layout.${extension}`, `${base}pages/_app.${extension}`] : [`${base}App.${extension}`, `${base}main.${extension}`, `${base}index.${extension}`];
  for (const file of candidates) {
    const text = await read(root, file); if (!text) continue;
    if (text.includes("<VoiceLayer")) { routerMounted = text.includes("<BrowserRouter"); mount = undefined; break; }
    const source = parse(file, text);
    const router = first(source, (node): node is ts.JsxElement => ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "BrowserRouter");
    const body = first(source, (node): node is ts.JsxElement => ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "body");
    const app = first(source, (node): node is ts.JsxSelfClosingElement => ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === "App");
    const node = router ?? (next ? body : undefined) ?? app;
    if (node) { mount = { file, text, node, router: Boolean(router) }; break; }
  }
  const navigate = next ? "next" : (mount?.router || routerMounted) && pkg.dependencies?.["react-router-dom"] ? "react-router" : "native";
  const mapImport = sourceDirectory ? "../../" : "../";
  const marker = "// @thevoice/generated: client layer";
  const client = `${next ? '"use client";\n' : ''}${marker}
import { useMemo${js ? "" : ", type ReactNode"} } from "react";
${navigate === "next" ? 'import { useRouter } from "next/navigation";\n' : navigate === "react-router" ? 'import { useNavigate } from "react-router-dom";\n' : ''}import { VoiceAssistant, browserHost } from "@thevoice/react";
import { httpPlanner } from "@thevoice/core";
import "@thevoice/react/styles.css";
import rawMap from "${mapImport}voice.capabilities.json";
import config from "${mapImport}voice.config.json";
export function VoiceLayer({ children }${js ? "" : ": { children: ReactNode }"}) {
  ${navigate === "next" ? "const router = useRouter();" : navigate === "react-router" ? "const navigate = useNavigate();" : ""}
  const options = useMemo(() => ({
    policy: config.policy${js ? "" : ' as "automatic" | "registered"'},
    planner: httpPlanner(config.endpoint + "/plan"),
    host: browserHost({
      includeValues: false,
      routes: rawMap.capabilities.filter(c => c.kind === "route" && c.path).map(c => ({ id: c.id, name: c.name, path: c.path${js ? "" : "!"} })),
      ${navigate === "next" ? "navigate: path => router.push(path)," : navigate === "react-router" ? "navigate: path => navigate(path)," : ""}
      actions: [],
    }),
  }), [${navigate === "next" ? "router" : navigate === "react-router" ? "navigate" : ""}]);
  return <VoiceAssistant options={options} transcribeEndpoint={config.endpoint + "/transcribe"}>{children}</VoiceAssistant>;
}
`;
  const clientFile = `${folder}/VoiceLayer.${extension}`;
  const existingClient = await read(root, clientFile);
  const installation = JSON.parse(await read(root, "voice.installation.json") ?? "{}");
  const digest = (text: string) => createHash("sha256").update(text).digest("hex");
  if (existingClient?.includes(marker) && existingClient !== client && installation.clientHash !== digest(existingClient)) throw new Error(`${clientFile} was customized. Refusing to overwrite it during repair.`);
  if (existingClient && !existingClient.includes(marker) && !(existingClient.includes("import rawMap from") && existingClient.includes("voice.config.json") && existingClient.includes("actions: []"))) throw new Error(`${clientFile} contains custom integration code. Refusing to overwrite it. Update packages separately or adapt that component.`);
  changes.push({ file: clientFile, content: client, previous: existingClient });
  if (js) {
    const legacy = `${folder}/VoiceLayer.tsx`; const text = await read(root, legacy);
    if (text && text.includes("import rawMap from") && text.includes("voice.config.json") && text.includes("actions: []")) {
      if (!await read(root, legacy + ".backup")) changes.push({ file: legacy + ".backup", content: text });
      remove.push(legacy);
    }
  }
  changes.push({ file: "voice.installation.json", content: JSON.stringify({ version: 2, clientFile, clientHash: digest(client) }, null, 2) + "\n" });
  if (mount) {
    const { file, text, node } = mount;
    let content: string;
    if (ts.isJsxElement(node)) {
      const lineStart = text.lastIndexOf("\n", node.getStart()) + 1;
      const indent = text.slice(lineStart, node.getStart()).match(/^\s*/)?.[0] ?? "";
      const inner = text.slice(node.openingElement.end, node.closingElement.getStart()).trimEnd();
      const children = inner.split("\n").map((line, i) => i && line.trim() ? "  " + line : line).join("\n");
      content = text.slice(0, node.openingElement.end) + `\n${indent}  <VoiceLayer>` + children + `\n${indent}  </VoiceLayer>\n${indent}` + text.slice(node.closingElement.getStart());
    } else content = text.slice(0, node.getStart()) + "<VoiceLayer>" + node.getText() + "</VoiceLayer>" + text.slice(node.end);
    let relative = path.relative(path.dirname(file), clientFile).replaceAll(path.sep, "/").replace(/\.[jt]sx$/, "");
    if (!relative.startsWith(".")) relative = "./" + relative;
    const source = parse(file, text);
    const imports = source.statements.filter(ts.isImportDeclaration);
    const position = imports.at(-1)?.end ?? (text.startsWith('"use client"') || text.startsWith("'use client'") ? source.statements[0].end : 0);
    content = content.slice(0, position) + `\nimport { VoiceLayer } from "${relative}";\n` + content.slice(position);
    changes.push({ file, content, previous: text });
  }
  let vite = false;
  if (!next) for (const file of ["vite.config.ts", "vite.config.js", "vite.config.mts", "vite.config.mjs"]) {
    const text = await read(root, file); if (!text) continue;
    vite = true;
    if (text.includes("voiceDevServer(")) break;
    const source = parse(file, text);
    const plugins = first(source, (node): node is ts.PropertyAssignment => ts.isPropertyAssignment(node) && node.name.getText(source) === "plugins" && ts.isArrayLiteralExpression(node.initializer));
    if (!plugins || !ts.isArrayLiteralExpression(plugins.initializer)) throw new Error(`Cannot safely add the local API to ${file}: plugins must be an array. No setup files have been written.`);
    const position = plugins.initializer.getStart(source) + 1;
    const content = 'import { voiceDevServer } from "@thevoice/server/vite";\n' + text.slice(0, position) + "voiceDevServer(), " + text.slice(position);
    changes.push({ file, content, previous: text }); break;
  }
  const serverFile = `${folder}/server.${js ? "js" : "ts"}`;
  if (!await read(root, serverFile)) changes.push({ file: serverFile, content: `// Production factory: supply the host's real providers, origins, and authentication.
import { createVoiceApp${js ? "" : ", type ServerOptions"} } from "@thevoice/server";
export function createHostVoiceApi(options${js ? "" : ": ServerOptions"}) { return createVoiceApp(options); }
` });
  if (!existingConfig) changes.push({ file: "voice.config.json", content: JSON.stringify({ policy, endpoint: "/api/voice", framework: next ? "next" : "react", persistence: false }, null, 2) + "\n" });
  if (!await read(root, "voice.overrides.json")) changes.push({ file: "voice.overrides.json", content: "{}\n" });
  if (!await read(root, ".env.voice.example")) changes.push({ file: ".env.voice.example", content: "# Copy these server-only settings into .env.local, then restart the dev server.\n# Never prefix a provider key with VITE_ or NEXT_PUBLIC_.\nGROQ_API_KEYS=\n# Optional single-key alternative:\n# GROQ_API_KEY=\n# Vite: /api/voice runs locally via voiceDevServer during npm run dev.\n# Production: mount /api/voice on your authenticated backend.\n" });
  const ignore = await read(root, ".gitignore") ?? "";
  if (!ignore.split(/\r?\n/).includes(".env.local")) changes.push({ file: ".gitignore", content: ignore + "\n# Local voice provider credentials\n.env.local\n", previous: ignore || undefined });
  return { framework: next ? "next" : "react", changes, remove, mounted: Boolean(mount) || Boolean(await Promise.all(candidates.map(f => read(root, f))).then(files => files.some(text => text?.includes("<VoiceLayer")))), localApi: vite };
}

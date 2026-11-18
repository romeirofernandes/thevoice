import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import ts from "typescript";
import { productionSetup } from "./production-setup.js";
export interface Change { file: string; content: string; previous?: string }
async function read(root: string, file: string) { try { return await fs.readFile(path.join(root, file), "utf8"); } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; } }
function parse(file: string, text: string) { return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /tsx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JSX); }
function first<T extends ts.Node>(source: ts.Node, predicate: (node: ts.Node) => node is T): T | undefined {
  if (predicate(source)) return source;
  let found: T | undefined;
  ts.forEachChild(source, node => { if (!found) found = first(node, predicate); }); return found;
}
export async function setupPlan(root: string, policy: string, repair: boolean, hosted?: string) {
  const pkg = JSON.parse((await read(root, "package.json"))!);
  const next = Boolean(pkg.dependencies?.next || pkg.devDependencies?.next);
  const sourceDirectory = await fs.stat(path.join(root, "src")).then(s => s.isDirectory()).catch(() => false);
  const sourceApp = next && await fs.stat(path.join(root, "src/app")).then(s => s.isDirectory()).catch(() => false);
  const base = next ? (sourceApp ? "src/" : "") : sourceDirectory ? "src/" : "";
  const js = !await read(root, "tsconfig.json") && (Boolean(await read(root, "jsconfig.json")) || Boolean(await read(root, `${base}main.jsx`)) || Boolean(await read(root, `${base}app/layout.jsx`)) || Boolean(await read(root, `${base}app/layout.js`)) || Boolean(await read(root, `${base}App.jsx`)) || Boolean(await read(root, `${base}App.js`)));
  const extension = js ? "jsx" : "tsx";
  const folder = `${base}voice`;
  const changes: Change[] = [];
  const remove: string[] = [];
  const existingConfig = await read(root, "voice.config.json");
  if (existingConfig && !repair) throw new Error("Voice is already configured. Run thevoice repair to complete or repair its integration.");
  if (hosted) {
    const url = new URL(hosted);
    if (!/^\/hosted\/[a-f0-9-]{36}$/.test(url.pathname) || url.search || url.hash || url.username || url.password ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
      throw new Error("Use the hosted install command from your project dashboard.");
    }
    if (existingConfig && !JSON.parse(existingConfig).hosted) throw new Error("This project already has a self-hosted installation.");
  }
  hosted ??= existingConfig ? JSON.parse(existingConfig).hosted : undefined;
  let routerMounted = false;
  let mount: { file: string; text: string; node: ts.JsxElement | ts.JsxSelfClosingElement; router: boolean } | undefined;
  const entryExtensions = js ? ["jsx", "js"] : ["tsx"];
  const candidates = next ? entryExtensions.map(ext => `${base}app/layout.${ext}`) : ["App", "main", "index"].flatMap(name => entryExtensions.map(ext => `${base}${name}.${ext}`));
  for (const file of candidates) {
    const text = await read(root, file); if (!text) continue;
    const source = parse(file, text);
    const routerNames = new Set(["BrowserRouter"]);
    for (const statement of source.statements) if (ts.isImportDeclaration(statement) && /react-router/.test(statement.moduleSpecifier.getText(source))) {
      const bindings = statement.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) for (const specifier of bindings.elements) if ((specifier.propertyName ?? specifier.name).text === "BrowserRouter") routerNames.add(specifier.name.text);
    }
    if (text.includes("<VoiceLayer")) { routerMounted = [...routerNames].some(name => text.includes("<" + name)); mount = undefined; break; }
    const router = first(source, (node): node is ts.JsxElement => ts.isJsxElement(node) && routerNames.has(node.openingElement.tagName.getText(source)));
    const body = first(source, (node): node is ts.JsxElement => ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "body");
    const app = first(source, (node): node is ts.JsxSelfClosingElement => ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === "App");
    const node = router ?? (next ? body : undefined) ?? app;
    if (node) { mount = { file, text, node, router: Boolean(router) }; break; }
  }
  if (!mount && !routerMounted && !await Promise.all(candidates.map(f => read(root, f))).then(files => files.some(text => text?.includes("<VoiceLayer")))) throw new Error("Cannot locate a supported root layout or React entry point. No files were written.");
  const navigate = next ? "next" : (mount?.router || routerMounted) && pkg.dependencies?.["react-router-dom"] ? "react-router" : "native";
  const mapImport = base ? "../../" : "../";
  const marker = "// @thevoice/generated: client layer";
  const client = `${next ? '"use client";\n' : ''}${marker}
import { useMemo${js ? "" : ", type ReactNode"} } from "react";
${navigate === "next" ? 'import { useRouter } from "next/navigation";\n' : navigate === "react-router" ? 'import { useNavigate } from "react-router-dom";\n' : ''}import { VoiceAssistant, browserHost, voiceClient${hosted ? ", indexedVoicePlanner" : ""} } from "@thevoice/react";
import "@thevoice/react/styles.css";
import rawMap from "${mapImport}voice.capabilities.json";
import config from "${mapImport}voice.config.json";
const capabilities = rawMap.capabilities${js ? "" : " as Array<{ id: string; name: string; kind: string; path?: string; description?: string }>"};
export function VoiceLayer({ children }${js ? "" : ": { children: ReactNode }"}) {
  ${navigate === "next" ? "const router = useRouter();" : navigate === "react-router" ? "const navigate = useNavigate();" : ""}
  const transport = useMemo(() => voiceClient(config.endpoint${hosted ? ', { release: rawMap.release, async token(signal) { if (!config.tokenEndpoint) return ""; if (!config.tokenEndpoint.startsWith("/") || config.tokenEndpoint.startsWith("//") || config.tokenEndpoint.includes(String.fromCharCode(92))) throw new Error("Use a same-origin token endpoint."); const response = await fetch(config.tokenEndpoint, { method: "POST", signal }); if (!response.ok) throw new Error("Sign in to the app before using voice."); return (await response.json()).token; } }' : ""}), []);
  ${hosted ? 'const indexedPlanner = useMemo(() => indexedVoicePlanner(transport.planner, capabilities, rawMap.knowledge), [transport]);' : ""}
  const options = useMemo(() => ({
    policy: config.policy${js ? "" : ' as "automatic" | "registered"'},
    planner: ${hosted ? "indexedPlanner" : "transport.planner"},
    ${hosted ? "incremental: true," : ""}
    host: browserHost({
      includeValues: false,
      routes: capabilities.filter(c => c.kind === "route" && c.path?.startsWith("/") && !c.path.startsWith("//")).map(c => ({ id: c.id, name: c.name, path: c.path${js ? "" : "!"} })),
      ${navigate === "next" ? "navigate: path => router.push(path)," : navigate === "react-router" ? "navigate: path => navigate(path)," : ""}
      actions: [],
    }),
  }), [transport${hosted ? ", indexedPlanner" : ""}${navigate === "next" ? ", router" : navigate === "react-router" ? ", navigate" : ""}]);
  return <VoiceAssistant options={options} transcribe={transport.transcribe}>{children}</VoiceAssistant>;
}
`;
  const clientFile = `${folder}/VoiceLayer.${extension}`;
  const existingClient = await read(root, clientFile);
  const installationText = await read(root, "voice.installation.json");
  const installation = JSON.parse(installationText ?? "{}");
  const digest = (text: string) => createHash("sha256").update(text).digest("hex");
  if (existingClient?.includes(marker) && existingClient !== client && installation.clientHash !== digest(existingClient)) throw new Error(`${clientFile} was customized. Refusing to overwrite it during repair.`);
  if (existingClient && !existingClient.includes(marker)) throw new Error(`${clientFile} contains custom integration code. Refusing to overwrite it. Update packages separately or adapt that component.`);
  changes.push({ file: clientFile, content: client, previous: existingClient });
  if (js) {
    const legacy = `${folder}/VoiceLayer.tsx`; const text = await read(root, legacy);
    if (text) {
      if (installation.clientFile !== legacy || installation.clientHash !== digest(text)) throw new Error(`${legacy} has no matching installer fingerprint. Refusing to remove a potentially customized component.`);
      if (!await read(root, legacy + ".backup")) changes.push({ file: legacy + ".backup", content: text });
      remove.push(legacy);
    }
  }
  changes.push({ file: "voice.installation.json", content: JSON.stringify({ version: 2, clientFile, clientHash: digest(client) }, null, 2) + "\n", previous: installationText });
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
  let outputDirectory = "dist";
  if (!next && !hosted) for (const file of ["vite.config.ts", "vite.config.js", "vite.config.mts", "vite.config.mjs"]) {
    const text = await read(root, file); if (!text) continue;
    vite = true;
    const source = parse(file, text);
    const outDir = first(source, (node): node is ts.PropertyAssignment => ts.isPropertyAssignment(node) && node.name.getText(source) === "outDir" && ts.isStringLiteral(node.initializer));
    if (outDir && ts.isStringLiteral(outDir.initializer)) outputDirectory = outDir.initializer.text;
    if (path.isAbsolute(outputDirectory) || path.normalize(outputDirectory).startsWith("..")) throw new Error("Vite output must stay inside this project for automatic production setup.");
    if (text.includes("voiceDevServer(")) break;
    const plugins = first(source, (node): node is ts.PropertyAssignment => ts.isPropertyAssignment(node) && node.name.getText(source) === "plugins" && ts.isArrayLiteralExpression(node.initializer));
    if (!plugins || !ts.isArrayLiteralExpression(plugins.initializer)) throw new Error(`Cannot safely add the local API to ${file}: plugins must be an array. No setup files have been written.`);
    const position = plugins.initializer.getStart(source) + 1;
    const content = 'import { voiceDevServer } from "@thevoice/server/vite";\n' + text.slice(0, position) + "voiceDevServer(), " + text.slice(position);
    changes.push({ file, content, previous: text }); break;
  }
  if (!next && !vite && !hosted) throw new Error("Automatic setup supports Vite and Next.js App Router. No supported Vite configuration was found; no files were written.");
  if (hosted) {
    const file = "package.json";
    const previous = (await read(root, file))!;
    const manifest = JSON.parse(previous);
    if (!manifest.scripts?.build) throw new Error("Define a build script before installing hosted voice.");
    const scan = "node node_modules/@thevoice/cli/dist/index.js scan --write --quiet";
    const prebuild = manifest.scripts.prebuild;
    if (!prebuild?.endsWith(scan)) manifest.scripts.prebuild = prebuild ? prebuild + " && " + scan : scan;
    changes.push({ file, previous, content: JSON.stringify(manifest, null, 2) + "\n" });
    if (!existingConfig || JSON.parse(existingConfig).endpoint !== hosted) changes.push({
      file: "voice.config.json", previous: existingConfig,
      content: JSON.stringify({ policy, hosted, endpoint: hosted, tokenEndpoint: "" }, null, 2) + "\n",
    });
  } else {
    changes.push(...await productionSetup(root, next, js, base, repair, outputDirectory));
  }
  if (!hosted && !existingConfig) changes.push({ file: "voice.config.json", content: JSON.stringify({ policy, endpoint: "/api/voice", framework: next ? "next" : "react", persistence: false }, null, 2) + "\n" });
  if (!await read(root, "voice.overrides.json")) changes.push({ file: "voice.overrides.json", content: "{}\n" });
  if (!hosted && !await read(root, ".env.voice.example")) changes.push({ file: ".env.voice.example", content: "# Copy these server-only settings into .env.local, then restart the dev server.\n# Never prefix a provider key with VITE_ or NEXT_PUBLIC_.\nGROQ_API_KEYS=\n# Optional single-key alternative:\n# GROQ_API_KEY=\n# Vite: /api/voice runs locally via voiceDevServer during npm run dev.\n# Production API routes are generated for Vercel/Next.js.\n# For a Vite Node deployment: npm run build && npm run voice:start.\n# Upload GROQ_API_KEYS and VOICE_SESSION_SECRET to your deployment environment.\n" });
  const previousIgnore = await read(root, ".gitignore");
  const ignore = previousIgnore ?? "";
  if (!hosted && !ignore.split(/\r?\n/).includes(".env.local")) changes.push({ file: ".gitignore", content: ignore + "\n# Local voice provider credentials\n.env.local\n", previous: previousIgnore });
  return { framework: next ? "next" : "react", changes, remove, mounted: Boolean(mount) || Boolean(await Promise.all(candidates.map(f => read(root, f))).then(files => files.some(text => text?.includes("<VoiceLayer")))), localApi: vite || next, productionApi: !hosted };
}

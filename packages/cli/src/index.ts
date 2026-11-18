import { promises as fs, realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { createHash } from "node:crypto";
import { setupPlan } from "./setup.js";
export interface MapEntry {
  id: string;
  name: string;
  path?: string;
  kind: "route" | "action";
  source: string;
  description?: string;
}
const ignored = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".scratch",
  "coverage",
  "vendor",
  "tests",
  "__tests__",
]);
async function sourceFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (ignored.has(entry.name) || entry.name.startsWith(".")) continue;
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...(await sourceFiles(target)));
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) files.push(target);
  }
  return files;
}
export async function discover(root: string): Promise<MapEntry[]> {
  const entries: MapEntry[] = [];
  for (const file of await sourceFiles(root)) {
    const relative = path.relative(root, file).replaceAll(path.sep, "/");
    const page = relative.match(
      /(?:^|\/)(?:src\/)?app\/(.*?)\/?page\.[jt]sx?$/,
    );
    if (page && !/[\[\]@]/.test(page[1])) {
      const route =
        "/" +
        page[1]
          .split("/")
          .filter((p) => p && !p.startsWith("("))
          .join("/");
      entries.push({
        id: `route:${route}`,
        name:
          route === "/"
            ? "Home"
            : route.split("/").at(-1)!.replaceAll("-", " "),
        path: route,
        kind: "route",
        source: relative,
      });
    }
    const source = ts.createSourceFile(
      file,
      await fs.readFile(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      /[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    if (page && !/[\[\]@]/.test(page[1])) {
      const labels = new Set<string>();
      function collect(node: ts.Node) {
        if (ts.isJsxElement(node) && ["button", "label", "h1", "h2", "legend"].includes(node.openingElement.tagName.getText(source))) {
          const label = node.children.filter(ts.isJsxText).map(child => child.text).join(" ").trim();
          if (label && label.length <= 100) labels.add(label);
        }
        ts.forEachChild(node, collect);
      }
      collect(source);
      const entry = entries.at(-1)!;
      if (labels.size) entry.description = [...labels].join(", ").slice(0, 500);
    }
    const literal = (node: ts.Node): string | undefined =>
      ts.isStringLiteral(node) ? node.text : undefined;
    const walk = (node: ts.Node) => {
      // Explicit route objects and action declarations, rather than guessing arbitrary function semantics.
      if (ts.isObjectLiteralExpression(node)) {
        const props = new Map<string, ts.Expression>();
        for (const prop of node.properties)
          if (
            ts.isPropertyAssignment(prop) &&
            prop.name &&
            ts.isIdentifier(prop.name)
          )
            props.set(prop.name.text, prop.initializer);
        const id = props.has("id") ? literal(props.get("id")!) : undefined;
        const name = props.has("name")
          ? literal(props.get("name")!)
          : undefined;
        const route = props.has("path")
          ? literal(props.get("path")!)
          : undefined;
        if (route?.startsWith("/") && !route.includes(":") && name)
          entries.push({
            id: id ?? `route:${route}`,
            name,
            path: route,
            kind: "route",
            source: relative,
          });
        else if (id && name && props.has("execute") && props.has("input"))
          entries.push({ id, name, kind: "action", source: relative });
      }
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const attrs = new Map(
          node.attributes.properties
            .filter(ts.isJsxAttribute)
            .map((a) => [a.name.getText(source), a.initializer]),
        );
        const value = attrs.get("path");
        if (
          value &&
          ts.isStringLiteral(value) &&
          value.text.startsWith("/") &&
          !value.text.includes(":")
        ) {
          const route = value.text;
          entries.push({
            id: `route:${route}`,
            name:
              route === "/"
                ? "Home"
                : route.split("/").at(-1)!.replaceAll("-", " "),
            path: route,
            kind: "route",
            source: relative,
          });
        }
      }
      ts.forEachChild(node, walk);
    };
    walk(source);
  }
  return [...new Map(entries.map((entry) => [entry.id, entry])).values()].sort(
    (a, b) => a.id.localeCompare(b.id),
  );
}
export async function generate(root: string, write = false) {
  const generated = await discover(root);
  let overrides: Record<string, Partial<MapEntry> | null> = {};
  try {
    overrides = JSON.parse(
      await fs.readFile(path.join(root, "voice.overrides.json"), "utf8"),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const map = new Map(generated.map((entry) => [entry.id, entry]));
  for (const [id, value] of Object.entries(overrides)) {
    if (value === null) map.delete(id);
    else map.set(id, { ...map.get(id), ...value, id } as MapEntry);
  }
  const capabilities = [...map.values()];
  let knowledge: string[] = [];
  const docs = await fs.readFile(path.join(root, "voice.context.md"), "utf8").catch(error => {
    if (error.code !== "ENOENT") throw error;
    return "";
  });
  knowledge = docs.slice(0, 16000).split(/\n(?=#{1,3} )|\n\s*\n/).map(section => section.trim().slice(0, 1200)).filter(Boolean).slice(0, 20);
  const release = createHash("sha256").update(JSON.stringify({ capabilities, knowledge })).digest("hex").slice(0, 16);
  const output = { version: 1, release, capabilities, knowledge };
  if (write)
    await fs.writeFile(
      path.join(root, "voice.capabilities.json"),
      JSON.stringify(output, null, 2) + "\n",
    );
  return output;
}
export async function initialize(root: string, options: { policy?: string; apply?: boolean; repair?: boolean; hosted?: string }) {
  if (!["automatic", "registered"].includes(options.policy ?? "")) throw new Error("Choose --policy automatic or --policy registered explicitly.");
  const plan = await setupPlan(root, options.policy!, options.repair ?? false, options.hosted);
  if (options.apply) {
    for (const change of plan.changes) {
      const current = await fs.readFile(path.join(root, change.file), "utf8").catch(error => { if (error.code === "ENOENT") return undefined; throw error; });
      if (current !== change.previous && current !== change.content) throw new Error(`${change.file} changed during setup. No files were written.`);
    }
    for (const change of plan.changes) {
      await fs.mkdir(path.dirname(path.join(root, change.file)), { recursive: true });
      await fs.writeFile(path.join(root, change.file), change.content, change.file === ".env.local" ? { mode: 0o600 } : undefined);
      if (change.file === ".env.local") await fs.chmod(path.join(root, change.file), 0o600);
    }
    for (const file of plan.remove) await fs.unlink(path.join(root, file));
    await generate(root, true);
  }
  return { ...plan, applied: !!options.apply };
}
async function main() {
  const [command = "help", ...args] = process.argv.slice(2);
  const root = process.cwd();
  if (command === "init") {
    const flag = args.indexOf("--policy");
    const result = await initialize(root, {
      policy: flag >= 0 ? args[flag + 1] : undefined,
      apply: args.includes("--apply"),
      repair: args.includes("--repair"),
      hosted: args.includes("--hosted") ? args[args.indexOf("--hosted") + 1] : undefined,
    });
    console.log(JSON.stringify({ ...result, changes: result.changes.map(c => c.file) }, null, 2));
    console.log(
      result.applied
        ? result.productionApi ? "Widget and production API installed. Set GROQ_API_KEYS in the server environment; VOICE_SESSION_SECRET was generated in .env.local. Vite: npm run build && npm run voice:start. Next.js: use your normal build/start." : "Hosted widget and build index installed."
        : "Preview only. Add --apply to write these new files.",
    );
  } else if (command === "scan") {
    const index = await generate(root, args.includes("--write"));
    if (!args.includes("--quiet")) console.log(JSON.stringify(index, null, 2));
  }
  else if (command === "watch") {
    const { watch } = await import("node:fs");
    let timer: ReturnType<typeof setTimeout> | undefined;
    await generate(root, true);
    console.log("Watching source changes. Overrides remain separate.");
    watch(root, { recursive: true }, (_event, file) => {
      if (
        !file ||
        file.includes("node_modules") ||
        file.includes(".git") ||
        (!/\.(tsx?|jsx?)$/.test(file) && file !== "voice.overrides.json" && file !== "voice.context.md")
      )
        return;
      clearTimeout(timer);
      timer = setTimeout(
        () =>
          void generate(root, true).catch((error) =>
            console.error(error.message),
          ),
        250,
      );
    });
  } else
    console.log(
      "thevoice init --policy automatic|registered [--apply]\nthevoice scan [--write]\nthevoice watch\nSource scanning is local and best effort. Dynamic routes require explicit overrides.",
    );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });

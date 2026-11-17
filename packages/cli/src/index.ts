#!/usr/bin/env node
import { promises as fs, realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
export interface MapEntry {
  id: string;
  name: string;
  path?: string;
  kind: "route" | "action";
  source: string;
}
const ignored = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".scratch",
  "coverage",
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
      /tsx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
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
  const output = { version: 1, capabilities: [...map.values()] };
  if (write)
    await fs.writeFile(
      path.join(root, "voice.capabilities.json"),
      JSON.stringify(output, null, 2) + "\n",
    );
  return output;
}
export async function initialize(
  root: string,
  options: { policy?: string; apply?: boolean },
) {
  if (!["automatic", "registered"].includes(options.policy ?? ""))
    throw new Error(
      "Choose --policy automatic or --policy registered explicitly.",
    );
  const pkg = JSON.parse(
    await fs.readFile(path.join(root, "package.json"), "utf8"),
  );
  const next = !!pkg.dependencies?.next;
  const config = {
    policy: options.policy,
    endpoint: "/api/voice",
    framework: next ? "next" : "react",
    persistence: false,
  };
  let sourceDirectory = false;
  try {
    sourceDirectory = (await fs.stat(path.join(root, "src"))).isDirectory();
  } catch {}
  const folder = sourceDirectory ? "src/voice" : "voice";
  const mapImport = sourceDirectory
    ? "../../voice.capabilities.json"
    : "../voice.capabilities.json";
  const client = `'use client';
import { useMemo, type ReactNode } from 'react';
${next ? "import { useRouter } from 'next/navigation';\n" : ""}import { VoiceAssistant, browserHost } from '@thevoice/react';
import { httpPlanner } from '@thevoice/core';
import '@thevoice/react/styles.css';
import rawMap from '${mapImport}';
import config from '${mapImport.replace("voice.capabilities.json", "voice.config.json")}';
const map = rawMap as { capabilities: Array<{ id: string; name: string; kind: string; path?: string }> };
export function VoiceLayer({ children }: { children: ReactNode }) {
  ${next ? "const router = useRouter();" : ""}
  const options = useMemo(() => ({
    policy: config.policy as 'automatic' | 'registered',
    planner: httpPlanner(config.endpoint + '/plan'),
    host: browserHost({
      routes: map.capabilities.filter(c => c.kind === 'route' && c.path).map(c => ({ id: c.id, name: c.name, path: c.path! })),
      ${next ? "navigate: path => router.push(path)," : ""}
      // Register business actions and, for Vite, your client-side router here.
      actions: [],
    }),
  }), [${next ? "router" : ""}]);
  return <VoiceAssistant options={options} transcribeEndpoint={config.endpoint + '/transcribe'}>{children}</VoiceAssistant>;
}
`;
  const backend = `import { createVoiceApp, groqProviders, type ServerOptions } from '@thevoice/server';
// Mount the returned app at /api/voice in your Hono backend.
// Supply the host application's real session lookup. Credentials stay server-side.
export function createHostVoiceApi(options: {
  apiKey: string;
  allowedOrigins: string[];
  authenticate: ServerOptions['authenticate'];
  retrieveContext?: ServerOptions['retrieveContext'];
}) {
  return createVoiceApp({
    allowedOrigins: options.allowedOrigins,
    authenticate: options.authenticate,
    retrieveContext: options.retrieveContext,
    providers: groqProviders({ apiKey: options.apiKey }),
  });
}
`;
  const changes = [
    {
      file: "voice.config.json",
      content: JSON.stringify(config, null, 2) + "\n",
    },
    { file: "voice.overrides.json", content: "{}\n" },
    { file: `${folder}/VoiceLayer.tsx`, content: client },
    { file: `${folder}/server.ts`, content: backend },
  ];
  for (const change of changes) {
    try {
      await fs.access(path.join(root, change.file));
      throw new Error(
        `${change.file} already exists; setup will not overwrite it.`,
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  if (options.apply) {
    for (const change of changes) {
      await fs.mkdir(path.dirname(path.join(root, change.file)), {
        recursive: true,
      });
      await fs.writeFile(path.join(root, change.file), change.content, {
        flag: "wx",
      });
    }
    await generate(root, true);
  }
  return { framework: config.framework, changes, applied: !!options.apply };
}
async function main() {
  const [command = "help", ...args] = process.argv.slice(2);
  const root = process.cwd();
  if (command === "init") {
    const flag = args.indexOf("--policy");
    const result = await initialize(root, {
      policy: flag >= 0 ? args[flag + 1] : undefined,
      apply: args.includes("--apply"),
    });
    console.log(JSON.stringify(result, null, 2));
    console.log(
      result.applied
        ? "Configuration written. Mount VoiceLayer in your root layout and connect the backend factory to host authentication."
        : "Preview only. Add --apply to write these new files.",
    );
  } else if (command === "scan")
    console.log(
      JSON.stringify(await generate(root, args.includes("--write")), null, 2),
    );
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
        (!/\.(tsx?|jsx?)$/.test(file) && file !== "voice.overrides.json")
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

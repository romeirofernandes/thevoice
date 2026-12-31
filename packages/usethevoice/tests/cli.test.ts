import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { apply, findApps, plan } from "../src/cli/init.js";
import { toFlow, learn } from "../src/cli/learn.js";
import { buildMap } from "../src/cli/scan.js";
import type { AgentState } from "../src/core/types.js";

let root = "";
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "usethevoice-"));
});
afterEach(() => fs.rm(root, { recursive: true, force: true }));
const project = async (files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), text);
  }
};
const read = (file: string) => fs.readFile(path.join(root, file), "utf8");
const vite = {
  "package.json": JSON.stringify({ dependencies: { react: "^19.0.0" } }),
  "index.html": "<div id=root></div>",
  "vite.config.ts": 'import react from "@vitejs/plugin-react";\nexport default { plugins: [react()] };\n',
};
const next = {
  "package.json":
    '{\n  "scripts": { "build": "next build" },\n  "dependencies": { "react": "19.0.0", "next": "16.0.0" }\n}',
  "app/layout.tsx":
    "export default function Layout({ children }) {\n  if (!children) return <html><body /></html>;\n  return <html><body>{children}</body></html>;\n}\n",
  "app/page.tsx": "export default () => <h1>Home</h1>;",
};

test("sets up a Vite app, and does nothing the second time", async () => {
  await project(vite);
  const first = await plan(root);
  await apply(root, first.changes);
  expect(await read("vite.config.ts")).toContain("plugins: [voice(), react()]");
  expect(await read(".gitignore")).toContain(".env.local");
  expect((await fs.stat(path.join(root, ".env.local"))).mode & 0o777).toBe(0o600);
  expect((await plan(root)).changes).toEqual([]);
});
test("sets up a Next.js app in the body that holds the page", async () => {
  await project(next);
  await apply(root, (await plan(root)).changes);
  expect(await read("app/layout.tsx")).toContain("{children}<VoiceLayer /></body>");
  expect(await read("app/api/voice/[step]/route.ts")).toContain("export const POST");
  expect(await read("package.json")).toContain("usethevoice scan && next build");
  expect((await plan(root)).changes).toEqual([]);
});
test("keeps a secret that is already there", async () => {
  await project({ ...vite, ".env.local": "GROQ_API_KEY=mine\n" });
  await apply(root, (await plan(root)).changes);
  expect(await read(".env.local")).toMatch(/^GROQ_API_KEY=mine\nVOICE_SESSION_SECRET=[0-9a-f]{64}\n$/);
});
test("writes nothing when a file changed in the meantime", async () => {
  await project(vite);
  const { changes } = await plan(root);
  await project({ "vite.config.ts": "export default { plugins: [] };" });
  await expect(apply(root, changes)).rejects.toThrow("Nothing was written");
  await expect(read("voice.notes.md")).rejects.toThrow();
});
test("refuses projects it can't handle", async () => {
  await expect(plan(root)).rejects.toThrow("package.json");
  await project({ "package.json": '{"dependencies":{"react":"17.0.2"}}' });
  await expect(plan(root)).rejects.toThrow("React 18");
});
test("sets up SvelteKit and Nuxt with React next to them", async () => {
  await project({
    "package.json": '{"devDependencies":{"@sveltejs/kit":"3","svelte":"5","vite":"8"}}',
    "tsconfig.json": "{}",
    "vite.config.ts": 'import { sveltekit } from "@sveltejs/kit/vite";\nexport default { plugins: [sveltekit()] };\n',
    "src/hooks.client.ts": "console.log(1);\n",
  });
  const kit = await plan(root);
  expect([kit.kind, ...kit.extra]).toEqual(["sveltekit", "react@19", "react-dom@19"]);
  await apply(root, kit.changes);
  expect(await read("src/hooks.client.ts")).toMatch(/mountVoice\(\{ map: map as [\s\S]*console\.log\(1\);/);
  expect(await read("vite.config.ts")).toContain("plugins: [voice({ widget: false }), sveltekit()]");
  expect(await read("src/routes/api/voice/[step]/+server.ts")).toContain("export const POST");
  expect((await plan(root)).changes).toEqual([]);
  await project({
    "package.json": '{"scripts":{"build":"nuxt build"},"dependencies":{"nuxt":"4","vue":"3"}}',
    "app/app.vue": "<template><NuxtPage /></template>",
  });
  await expect(read(".env")).rejects.toThrow();
  const nuxt = await plan(root);
  expect(nuxt.changes.map(change => change.file)).toEqual(
    expect.arrayContaining(["app/plugins/voice.client.ts", "server/api/voice/[step].post.ts", ".env"]),
  );
});
test("adds only what's missing to a Vue or Svelte app on Vite", async () => {
  await project({
    ...vite,
    "package.json": '{"dependencies":{"vue":"3"}}',
    "vite.config.ts": 'import vue from "@vitejs/plugin-vue";\nexport default { plugins: [vue()] };\n',
  });
  expect((await plan(root)).extra).toEqual(["react@19", "react-dom@19"]);
  await expect(plan(path.join(root, "nowhere"))).rejects.toThrow("package.json");
});
test("finds the app from the top of a repo", async () => {
  await project({
    "package.json": '{"workspaces":["apps/*"]}',
    "server/package.json": '{"dependencies":{"express":"5"}}',
    ...Object.fromEntries(Object.entries(vite).map(([name, text]) => [`apps/web/${name}`, text])),
  });
  expect(await findApps(root)).toEqual([{ folder: "apps/web", kind: "vite" }]);
  await project(Object.fromEntries(Object.entries(next).map(([name, text]) => [`apps/docs/${name}`, text])));
  expect((await findApps(root)).map(app => app.folder)).toEqual(["apps/docs", "apps/web"]);
  expect(await findApps(path.join(root, "apps/web"))).toEqual([{ folder: "", kind: "vite" }]);
});
test("maps Vue, SvelteKit and Nuxt screens", async () => {
  const people =
    '<script setup>\nimport Row from "./Row.vue";\nconst secret = "not a label";\n</script>\n<template><h1>People</h1><Row /><label>Name <input v-model="name"></label><button @click="() => add()">Add person</button></template>';
  const row = '<template><button aria-label="Delete person"><i /></button></template>';
  await project({
    ...vite,
    "package.json": '{"dependencies":{"vue":"3"}}',
    "src/router.ts":
      'import { createRouter } from "vue-router";\nexport default createRouter({ routes: [{ path: "/people/:id", component: () => import("./pages/People.vue") }] });',
    "src/pages/People.vue": people,
    "src/pages/Row.vue": row,
  });
  const vue = await buildMap(root);
  expect(vue.screens.map(screen => screen.path)).toEqual(["/people/:id"]);
  expect(vue.screens[0].headings).toEqual(["People"]);
  expect(vue.screens[0].controls).toEqual([
    { kind: "button", name: "Add person" },
    { kind: "field", name: "Name" },
    { kind: "button", name: "Delete person", risky: true },
  ]);
  expect(JSON.stringify(vue)).not.toContain("secret");
  await project({
    "package.json": '{"dependencies":{"nuxt":"4"}}',
    "src/router.ts": "",
    "app/pages/index.vue": people,
    "app/pages/people/[id].vue": people,
    "src/routes/(app)/teams/[slug]/+page.svelte": "<h2>Team {name}</h2>",
  });
  expect((await buildMap(root)).screens.map(screen => screen.path).sort()).toEqual(
    ["/", "/People", "/Row", "/people/:id", "/teams/:slug"].sort(),
  );
});
test("maps React Router and Next.js screens", async () => {
  await project({
    ...vite,
    "src/App.tsx":
      'import { Routes, Route } from "react-router-dom";\nimport { People } from "./People";\nexport const App = () => <Routes><Route path="/people" element={<People />} /></Routes>;',
    "src/People.tsx": "export const People = () => <main><h1>People</h1><button>Add person</button></main>;",
  });
  const map = await buildMap(root);
  expect(map.screens.find(screen => screen.path === "/people")).toBeTruthy();
  expect(JSON.stringify(map)).toContain("Add person");
  expect(JSON.stringify(map)).not.toContain("import ");
});
test("a developer's changes to the map win", async () => {
  await project({
    ...next,
    "app/admin/page.tsx": "export default () => <h1>Admin</h1>;",
    "voice.overrides.json": '{"/admin":false,"/":{"name":"Start"}}',
    "voice.notes.md": "We sell socks.\n\nPairs cost 4 euros.",
  });
  const map = await buildMap(root);
  expect(map.screens.map(screen => screen.path)).toEqual(["/"]);
  expect(map.screens[0].name).toBe("Start");
  expect(map.knowledge?.map(item => item.text)).toEqual(["We sell socks.", "Pairs cost 4 euros."]);
});

const state = (status: "worked" | "unsure") =>
  ({
    status: "done",
    result: "finished",
    message: "",
    steps: [
      {
        route: "/people?page=2",
        label: 'Type "Ann Secret" in Name in New person',
        status: "worked",
        evidence: "",
        action: { operation: "fill", target: "a1", value: "Ann Secret" },
      },
      {
        route: "/people",
        label: "Press Save in New person",
        status,
        evidence: "",
        action: { operation: "click", target: "a2", value: "" },
      },
    ],
  }) as unknown as AgentState;
test("a learned task leaves out what was typed", () => {
  const flow = toFlow("f1", "add a person", state("worked"))!;
  expect(flow.route).toBe("/people");
  expect(flow.steps.map(step => step.name)).toEqual(["Name", "Save"]);
  expect(JSON.stringify(flow)).not.toContain("Ann Secret");
});
test("an uncertain run is not learned", () => expect(toFlow("f1", "add a person", state("unsure"))).toBeUndefined());
test("learn stays on this machine", () => expect(learn(root, ["https://example.com"])).rejects.toThrow("own machine"));
test("hides .env.local from git even when .env already is", async () => {
  await project({ ...vite, ".gitignore": "node_modules\n.env\n" });
  await apply(root, (await plan(root)).changes);
  expect(await read(".gitignore")).toBe("node_modules\n.env\n.env.local\n");
});
test("copes with an empty .gitignore", async () => {
  await project({ ...vite, ".gitignore": "" });
  await apply(root, (await plan(root)).changes);
  expect(await read(".gitignore")).toBe(".env.local\n");
});
test("goes in Vite's own plugins, not in esbuild's", async () => {
  await project({
    ...vite,
    "vite.config.ts": "export default { optimizeDeps: { esbuildOptions: { plugins: [] } }, plugins: [] };",
  });
  await apply(root, (await plan(root)).changes);
  expect(await read("vite.config.ts")).toContain("{ esbuildOptions: { plugins: [] } }, plugins: [voice()]");
});
test("finds screens in folders that sound like build output", async () => {
  await project({
    ...next,
    "app/page.tsx": "export default () => <h1>Home</h1>",
    "app/build/page.tsx": "export default () => <h1>Build</h1>",
    "app/vendor/page.tsx": "export default () => <h1>Vendors</h1>",
    "build/app/old/page.tsx": "export default () => <h1>Old</h1>",
  });
  expect((await buildMap(root)).screens.map(screen => screen.path)).toEqual(["/", "/build", "/vendor"]);
});

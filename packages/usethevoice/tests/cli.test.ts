import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { apply, plan } from "../src/cli/init.js";
import { toFlow, learn } from "../src/cli/learn.js";
import { buildMap } from "../src/cli/scan.js";
import type { AgentState } from "../src/core/types.js";

let root = "";
beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), "usethevoice-")); });
afterEach(() => fs.rm(root, { recursive: true, force: true }));
const project = async (files: Record<string, string>) => { for (const [name, text] of Object.entries(files)) { await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true }); await fs.writeFile(path.join(root, name), text); } };
const read = (file: string) => fs.readFile(path.join(root, file), "utf8");
const vite = { "package.json": JSON.stringify({ dependencies: { react: "^19.0.0" } }), "index.html": "<div id=root></div>", "vite.config.ts": 'import react from "@vitejs/plugin-react";\nexport default { plugins: [react()] };\n' };
const next = { "package.json": '{\n  "scripts": { "build": "next build" },\n  "dependencies": { "react": "19.0.0", "next": "16.0.0" }\n}', "app/layout.tsx": "export default function Layout({ children }) {\n  if (!children) return <html><body /></html>;\n  return <html><body>{children}</body></html>;\n}\n", "app/page.tsx": "export default () => <h1>Home</h1>;" };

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
test("maps React Router and Next.js screens", async () => {
  await project({ ...vite, "src/App.tsx": 'import { Routes, Route } from "react-router-dom";\nimport { People } from "./People";\nexport const App = () => <Routes><Route path="/people" element={<People />} /></Routes>;', "src/People.tsx": "export const People = () => <main><h1>People</h1><button>Add person</button></main>;" });
  const map = await buildMap(root);
  expect(map.screens.find(screen => screen.path === "/people")).toBeTruthy();
  expect(JSON.stringify(map)).toContain("Add person");
  expect(JSON.stringify(map)).not.toContain("import ");
});
test("a developer's changes to the map win", async () => {
  await project({ ...next, "app/admin/page.tsx": "export default () => <h1>Admin</h1>;", "voice.overrides.json": '{"/admin":false,"/":{"name":"Start"}}', "voice.notes.md": "We sell socks.\n\nPairs cost 4 euros." });
  const map = await buildMap(root);
  expect(map.screens.map(screen => screen.path)).toEqual(["/"]);
  expect(map.screens[0].name).toBe("Start");
  expect(map.knowledge?.map(item => item.text)).toEqual(["We sell socks.", "Pairs cost 4 euros."]);
});

const state = (status: "worked" | "unsure") => ({ status: "done", result: "finished", message: "", steps: [
  { route: "/people?page=2", label: 'Type "Ann Secret" in Name in New person', status: "worked", evidence: "", action: { operation: "fill", target: "a1", value: "Ann Secret" } },
  { route: "/people", label: "Press Save in New person", status, evidence: "", action: { operation: "click", target: "a2", value: "" } },
] }) as unknown as AgentState;
test("a learned task leaves out what was typed", () => {
  const flow = toFlow("f1", "add a person", state("worked"))!;
  expect(flow.route).toBe("/people");
  expect(flow.steps.map(step => step.name)).toEqual(["Name", "Save"]);
  expect(JSON.stringify(flow)).not.toContain("Ann Secret");
});
test("an uncertain run is not learned", () => expect(toFlow("f1", "add a person", state("unsure"))).toBeUndefined());
test("learn stays on this machine", () => expect(learn(root, ["https://example.com"])).rejects.toThrow("own machine"));

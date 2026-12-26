import { it, expect } from "vitest";
import {
  mkdtemp,
  writeFile,
  readFile,
  rm,
  mkdir,
  symlink,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { generate, initialize } from "../packages/cli/src/index";
it("regenerates routes while preserving developer overrides and removing deleted source", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "voice-cli-"));
  try {
    await writeFile(path.join(root, "package.json"), "{}");
    await writeFile(path.join(root, "App.tsx"), 'export default function App(){ return <BrowserRouter><main>App</main></BrowserRouter> }');
    await writeFile(path.join(root, "vite.config.ts"), 'export default defineConfig({ plugins: [react()] });');
    await mkdir(path.join(root, "app", "settings"), { recursive: true });
    await writeFile(
      path.join(root, "app/settings/page.tsx"),
      "export default function Page(){return <h1>Settings</h1>}",
    );
    await writeFile(
      path.join(root, "voice.overrides.json"),
      JSON.stringify({ "route:/settings": { name: "Preferences" } }),
    );
    expect((await generate(root, true)).capabilities[0].name).toBe(
      "Preferences",
    );
    await rm(path.join(root, "app"), { recursive: true });
    await writeFile(path.join(root, "voice.overrides.json"), "{}");
    expect((await generate(root)).capabilities).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
it("requires policy and previews setup without writing until explicitly applied", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "voice-init-"));
  try {
    await writeFile(path.join(root, "package.json"), "{}");
    await writeFile(path.join(root, "App.tsx"), 'export default function App(){ return <BrowserRouter><main>App</main></BrowserRouter> }');
    await writeFile(path.join(root, "vite.config.ts"), 'export default defineConfig({ plugins: [react()] });');
    await expect(initialize(root, {})).rejects.toThrow("policy");
    const preview = await initialize(root, { policy: "registered" });
    expect(preview.applied).toBe(false);
    expect(preview.changes.some((c) => c.file.endsWith("VoiceLayer.tsx"))).toBe(
      true,
    );
    expect(preview.changes.some((c) => c.file.endsWith(".voice/api.mjs"))).toBe(
      true,
    );
    await expect(
      readFile(path.join(root, "voice.config.json")),
    ).rejects.toThrow();
    await initialize(root, { policy: "registered", apply: true });
    expect(
      JSON.parse(await readFile(path.join(root, "voice.config.json"), "utf8"))
        .policy,
    ).toBe("registered");
    await expect(
      initialize(root, { policy: "automatic", apply: true }),
    ).rejects.toThrow("already configured");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("runs when invoked through an installed binary symlink", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "voice-bin-"));
  try {
    const link = path.join(root, "thevoice.ts");
    await symlink(path.resolve("packages/cli/src/index.ts"), link);
    const output = execFileSync(
      process.execPath,
      ["--import", "tsx", link, "help"],
      { encoding: "utf8" },
    );
    expect(output).toContain("thevoice init");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
it("mounts a JavaScript Vite app inside BrowserRouter and provides local API and env setup", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "voice-vite-js-"));
  try {
    await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "package.json"), JSON.stringify({ dependencies: { react: "19", "react-router-dom": "7" } }));
    await writeFile(path.join(root, "jsconfig.json"), "{}");
    await writeFile(path.join(root, "vite.config.js"), 'export default defineConfig({ plugins: [react()] });');
    await writeFile(path.join(root, "src/App.jsx"), 'import { BrowserRouter } from "react-router-dom"; export default function App() { return <BrowserRouter><main>App</main></BrowserRouter> }');
    const result = await initialize(root, { policy: "automatic", apply: true });
    expect(result.mounted).toBe(true); expect(result.localApi).toBe(true);
    expect((await readFile(path.join(root, "src/App.jsx"), "utf8")).replace(/\s+/g, "")).toContain("<VoiceLayer><main>App</main></VoiceLayer>");
    const layer = await readFile(path.join(root, "src/voice/VoiceLayer.jsx"), "utf8");
    expect(layer).toContain("useNavigate"); expect(layer).not.toContain("as 'automatic'");
    expect(await readFile(path.join(root, "vite.config.js"), "utf8")).toContain("voiceDevServer()");
    expect(await readFile(path.join(root, ".env.voice.example"), "utf8")).toContain("GROQ_API_KEYS=");
    await initialize(root, { policy: "automatic", apply: true, repair: true });
    const app = await readFile(path.join(root, "src/App.jsx"), "utf8");
    expect(app.match(/<VoiceLayer>/g)).toHaveLength(1);
    expect(await readFile(path.join(root, "src/voice/VoiceLayer.jsx"), "utf8")).toContain("useNavigate");
    await writeFile(path.join(root, "src/voice/VoiceLayer.jsx"), layer + "\n// Host customization\n");
    await expect(initialize(root, { policy: "automatic", apply: true, repair: true })).rejects.toThrow("customized");
  } finally { await rm(root, { recursive: true, force: true }); }
});
it("generates actual Next production routes and a signing secret without changing caller-owned files on conflict", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "voice-next-"));
  try {
    await mkdir(path.join(root, "app"), { recursive: true });
    await writeFile(path.join(root, "package.json"), JSON.stringify({ dependencies: { next: "16", react: "19" } }));
    await writeFile(path.join(root, "app/layout.tsx"), 'export default function Layout({children}) {return <html><body>{children}</body></html>}');
    await initialize(root, { policy: "automatic", apply: true });
    expect(await readFile(path.join(root, "app/api/voice/session/route.ts"), "utf8")).toContain("voiceApi.fetch");
    expect(await readFile(path.join(root, ".env.local"), "utf8")).toMatch(/VOICE_SESSION_SECRET=[a-f0-9]{64}/);
    expect(await readFile(path.join(root, "voice.config.json"), "utf8")).not.toContain("SECRET");
    const before = await readFile(path.join(root, "app/layout.tsx"), "utf8");
    await writeFile(path.join(root, "app/api/voice/plan/route.ts"), "// Host-owned custom endpoint");
    await expect(initialize(root, { policy: "automatic", apply: true, repair: true })).rejects.toThrow("Refusing to replace");
    expect(await readFile(path.join(root, "app/layout.tsx"), "utf8")).toBe(before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("supports Next layout.js beside an unrelated src folder and preserves an empty gitignore", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "voice-next-js-"));
  try {
    await mkdir(path.join(root, "app")); await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "package.json"), JSON.stringify({ dependencies: { next: "16", react: "19" } }));
    await writeFile(path.join(root, ".gitignore"), "");
    await writeFile(path.join(root, "app/layout.js"), 'export default function Layout({children}) {return <html><body>{children}</body></html>}');
    await initialize(root, { policy: "automatic", apply: true });
    expect(await readFile(path.join(root, "app/layout.js"), "utf8")).toContain("<VoiceLayer>");
    expect(await readFile(path.join(root, "voice/VoiceLayer.jsx"), "utf8")).toContain('../voice.capabilities.json');
    expect(await readFile(path.join(root, "app/api/voice/session/route.js"), "utf8")).toContain("voiceApi.fetch");
    expect(await readFile(path.join(root, ".gitignore"), "utf8")).toContain(".env.local");
  } finally { await rm(root, { recursive: true, force: true }); }
});
it("refuses to repair an app that used the retired hosted service", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "voice-retired-"));
  try {
    const config = JSON.stringify({ hosted: "https://voice.example/hosted/x" });
    await writeFile(path.join(root, "package.json"), "{}");
    await writeFile(path.join(root, "voice.config.json"), config);
    await expect(initialize(root, { policy: "automatic", apply: true, repair: true })).rejects.toThrow("retired hosted service");
    expect(await readFile(path.join(root, "voice.config.json"), "utf8")).toBe(config);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

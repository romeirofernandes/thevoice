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
    await expect(initialize(root, {})).rejects.toThrow("policy");
    const preview = await initialize(root, { policy: "registered" });
    expect(preview.applied).toBe(false);
    expect(preview.changes.some((c) => c.file.endsWith("VoiceLayer.tsx"))).toBe(
      true,
    );
    expect(preview.changes.some((c) => c.file.endsWith("server.ts"))).toBe(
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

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
    ).rejects.toThrow("overwrite");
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

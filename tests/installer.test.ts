import { it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const executable = path.resolve("scripts/cli.mjs");
it("exposes init and update through the actual npx entry point", () => {
  const result = spawnSync(process.execPath, [executable, "--help"], { encoding: "utf8" });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("thevoice init");
  expect(result.stdout).toContain("thevoice update");
});
it("rejects unsupported projects before downloading or installing anything", () => {
  const cwd = mkdtempSync(path.join(tmpdir(), "voice-entry-"));
  try {
    let result = spawnSync(process.execPath, [executable, "init"], { cwd, encoding: "utf8" });
    expect(result.status).toBe(1); expect(result.stderr).toContain("package.json");
    writeFileSync(path.join(cwd, "package.json"), "{}");
    result = spawnSync(process.execPath, [executable, "init"], { cwd, encoding: "utf8" });
    expect(result.status).toBe(1); expect(result.stderr).toContain("React was not found");
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

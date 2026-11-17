import { it, expect } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
it("deployment targets only its supplied disposable project and sends secrets through stdin", () => {
  const root = mkdtempSync(path.join(tmpdir(), "voice-deploy-test-"));
  const bin = path.join(root, "bin"); mkdirSync(bin);
  const log = path.join(root, "calls.jsonl");
  writeFileSync(path.join(root, "voice.installation.json"), "{}");
  writeFileSync(path.join(root, ".env.local"), "GROQ_API_KEYS=fixture-provider\nVOICE_SESSION_SECRET=" + "a".repeat(64) + "\n");
  const executable = path.join(bin, "npx");
  writeFileSync(executable, `#!/usr/bin/env node\nconst fs=require('node:fs');const args=process.argv.slice(2);fs.appendFileSync(${JSON.stringify(log)},JSON.stringify({cwd:process.cwd(),args,input:args.includes('env')?fs.readFileSync(0,'utf8'):null})+'\\n');`); chmodSync(executable, 0o755);
  try {
    const script = `const {deployProject}=await import(${JSON.stringify(new URL("../scripts/deploy.mjs", import.meta.url).href)});await deployProject(${JSON.stringify(root)});`;
    execFileSync(process.execPath, ["--input-type=module", "-e", script], { env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH }, stdio: "pipe" });
    const calls = readFileSync(log,"utf8").trim().split("\n").map(line=>JSON.parse(line));
    expect(calls.every(call => realpathSync(call.cwd) === realpathSync(root))).toBe(true);
    const uploads = calls.filter(call => call.args.includes("env"));
    expect(uploads).toHaveLength(4);
    expect(uploads.every(call => call.args.includes("--environment") && call.args.includes("--yes") && call.args.includes("secret"))).toBe(true);
    expect(calls.some(call => call.args.includes("--prod"))).toBe(true);
    expect(calls.every(call => !call.args.join(" ").includes("fixture-provider"))).toBe(true);
    expect(calls.find(call => call.args.includes("GROQ_API_KEYS")).input.trim()).toBe("fixture-provider");
  } finally { rmSync(root, { recursive:true, force:true }); }
});

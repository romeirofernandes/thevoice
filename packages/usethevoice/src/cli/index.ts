#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { apply, plan, saveKey, SetupError } from "./init.js";
import { writeMap } from "./scan.js";
import { learn } from "./learn.js";

const own = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8")) as { version: string };
/** Where the package is installed from. Change to `usethevoice@${own.version}` once it is on npm. */
const packageSpec = `https://usethevoice.pages.dev/usethevoice-${own.version}.tgz`;
const colour = process.stdout.isTTY && !process.env.NO_COLOR;
const bold = (text: string) => colour ? `\x1b[1m${text}\x1b[22m` : text;
const dim = (text: string) => colour ? `\x1b[2m${text}\x1b[22m` : text;

function manager(root: string) {
  for (let folder = root; ; folder = path.dirname(folder)) {
    for (const [file, name] of [["pnpm-lock.yaml", "pnpm"], ["bun.lock", "bun"], ["bun.lockb", "bun"], ["yarn.lock", "yarn"], ["package-lock.json", "npm"]]) if (existsSync(path.join(folder, file))) return name;
    if (path.dirname(folder) === folder || existsSync(path.join(folder, ".git"))) return "npm";
  }
}
/** Reads a key without showing it or leaving it in the shell's history. */
function hidden(question: string) {
  return new Promise<string>((resolve, reject) => {
    process.stdout.write(question);
    let answer = "";
    const input = process.stdin;
    const done = () => { input.off("data", read); input.setRawMode(false); input.pause(); process.stdout.write("\n"); };
    const read = (chunk: Buffer) => {
      for (const letter of chunk.toString()) {
        if (letter === "\u0003") { done(); reject(new SetupError("Stopped.")); return; }
        if (letter === "\r" || letter === "\n") { done(); resolve(answer); return; }
        if (letter === "\u007f" || letter === "\b") answer = answer.slice(0, -1);
        else if (/[\w,=-]/.test(letter)) answer += letter;
      }
    };
    input.setRawMode(true); input.resume(); input.on("data", read);
  });
}
async function init(root: string, args: string[]) {
  const steps = await plan(root);
  const tool = manager(root);
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { dependencies?: Record<string, string> };
  const where = args.find(arg => arg.startsWith("--from="))?.slice(7) ?? process.env.USETHEVOICE_SPEC ?? packageSpec;
  const install = !pkg.dependencies?.usethevoice && !args.includes("--no-install");
  console.log(`\n${bold("The Voice")} will ${steps.changes.length || install ? "change" : "leave"} this ${steps.kind === "next" ? "Next.js" : "Vite"} project${steps.changes.length || install ? "" : " as it is, it's already set up"}:`);
  if (install) console.log(`  package.json ${dim("adds usethevoice")}`);
  for (const change of steps.changes) console.log(`  ${change.file} ${dim(change.note)}`);
  console.log(`  voice.map.json ${dim("your screens and buttons, read on this machine")}`);
  if (args.includes("--dry-run")) return;
  if (process.stdin.isTTY && !args.includes("--yes")) {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await prompt.question("\nGo ahead? (Y/n) ");
    prompt.close();
    if (/^n/i.test(answer.trim())) return console.log("Nothing changed.");
  }
  if (install) {
    // pnpm and old yarn refuse to add to a workspace root unless told it's meant.
    const workspace = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { workspaces?: unknown };
    const rootFlag = tool === "pnpm" && existsSync(path.join(root, "pnpm-workspace.yaml")) ? ["-w"] : tool === "yarn" && workspace.workspaces && !existsSync(path.join(root, ".yarnrc.yml")) ? ["-W"] : [];
    console.log(dim(`\nInstalling with ${tool}…`));
    const result = spawnSync(tool, [tool === "npm" ? "install" : "add", ...rootFlag, where], { cwd: root, stdio: ["ignore", "ignore", "inherit"], shell: process.platform === "win32" });
    if (result.status !== 0) throw new SetupError(`${tool} couldn't install the package. Nothing else was changed.`);
    // The install rewrote package.json, so work the edits out again from what's there now.
    steps.changes = (await plan(root)).changes;
  }
  await apply(root, steps.changes);
  const map = await writeMap(root);
  console.log(map.screens.length ? `\nMapped ${map.screens.length} ${map.screens.length === 1 ? "screen" : "screens"}.` : "\nNo routes found, so it will work from the page itself.");
  let missing = steps.needsKey;
  if (missing && process.stdin.isTTY && !args.includes("--yes")) {
    console.log(`\nIt needs a Groq key. They're free at ${bold("https://console.groq.com/keys")}`);
    const key = (await hidden("Paste it here (hidden, saved to .env.local): ")).replace(/^GROQ_API_KEYS?=/, "");
    if (key) { await saveKey(root, key); missing = false; }
  }
  const run = `${tool}${tool === "npm" ? " run" : ""} dev`;
  console.log(`\n${bold("Done.")} ${missing ? `Add GROQ_API_KEY to .env.local, then run ${bold(run)}.` : `Run ${bold(run)}, then press Alt+V and speak.`}`);
  console.log(`Write what your site is in ${bold("voice.notes.md")} so it can answer questions about it.`);
  console.log(dim(`When you deploy, set GROQ_API_KEY and VOICE_SESSION_SECRET on your host${steps.host || steps.kind === "next" ? "" : ", and add the one API route it needs: https://usethevoice.pages.dev/llms-full.txt"}.`));
}
async function main() {
  const [command = "help", ...args] = process.argv.slice(2);
  const root = process.cwd();
  if (command === "init") return init(root, args);
  if (command === "scan") { const map = await writeMap(root); if (!args.includes("--quiet")) console.log(`voice.map.json has ${map.screens.length} screens.`); return; }
  if (command === "learn") return learn(root, args);
  if (command === "--version" || command === "-v") return console.log(own.version);
  console.log(`${bold("usethevoice")} ${own.version}

  init           add it to this project
    --yes        don't ask questions
    --dry-run    only show what would change
  scan           read your screens again into voice.map.json
  learn <url>    try tasks in your local app and keep the steps that work`);
  if (!["help", "--help", "-h"].includes(command)) process.exitCode = 1;
}
main().catch(error => { console.error(`\n${error instanceof Error ? error.message : error}`); process.exit(1); });

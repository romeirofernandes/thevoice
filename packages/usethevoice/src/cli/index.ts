#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { apply, findApps, plan, saveKey, SetupError, type Kind } from "./init.js";
import { writeMap } from "./scan.js";
import { learn } from "./learn.js";
import { draft, suggest } from "./suggest.js";

const own = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8"),
) as { version: string };
/** The version that ran is the version that gets installed. */
const packageSpec = `usethevoice@${own.version}`;
const colour = process.stdout.isTTY && !process.env.NO_COLOR;
const bold = (text: string) => (colour ? `\x1b[1m${text}\x1b[22m` : text);
const dim = (text: string) => (colour ? `\x1b[2m${text}\x1b[22m` : text);

function manager(root: string) {
  for (let folder = root; ; folder = path.dirname(folder)) {
    for (const [file, name] of [
      ["pnpm-lock.yaml", "pnpm"],
      ["bun.lock", "bun"],
      ["bun.lockb", "bun"],
      ["yarn.lock", "yarn"],
      ["package-lock.json", "npm"],
    ])
      if (existsSync(path.join(folder, file))) return name;
    if (path.dirname(folder) === folder || existsSync(path.join(folder, ".git"))) return "npm";
  }
}
/** Reads a key without showing it or leaving it in the shell's history. */
function hidden(question: string) {
  return new Promise<string>((resolve, reject) => {
    process.stdout.write(question);
    let answer = "";
    const input = process.stdin;
    const done = () => {
      input.off("data", read);
      input.setRawMode(false);
      input.pause();
      process.stdout.write("\n");
    };
    const read = (chunk: Buffer) => {
      for (const letter of chunk.toString()) {
        if (letter === "\u0003") {
          done();
          reject(new SetupError("Stopped."));
          return;
        }
        if (letter === "\r" || letter === "\n") {
          done();
          resolve(answer);
          return;
        }
        if (letter === "\u007f" || letter === "\b") answer = answer.slice(0, -1);
        else if (/[\w,=-]/.test(letter)) answer += letter;
      }
    };
    input.setRawMode(true);
    input.resume();
    input.on("data", read);
  });
}
const names: Record<Kind, string> = { vite: "Vite", next: "Next.js", sveltekit: "SvelteKit", nuxt: "Nuxt" };
/** People run this at the top of a repo. The app is often a folder or two down. */
async function choose(start: string, args: string[]) {
  const named = args.find(arg => !arg.startsWith("-"));
  if (named) {
    const folder = path.resolve(start, named);
    if (!existsSync(folder)) throw new SetupError(`There's no folder called ${named} here.`);
    return folder;
  }
  const apps = await findApps(start);
  if (!apps.length || !apps[0].folder) return start;
  if (apps.length === 1) {
    console.log(`\nYour app is in ${bold(apps[0].folder)}, so I'll set it up there.`);
    return path.join(start, apps[0].folder);
  }
  const list = apps.map((app, i) => `  ${i + 1}  ${app.folder} ${dim(names[app.kind])}`).join("\n");
  if (!process.stdin.isTTY || args.includes("--yes"))
    throw new SetupError(
      `There's more than one app here:\n${list}\n\nSay which one, like this: init ${apps[0].folder}`,
    );
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question(`\nThere's more than one app here:\n${list}\n\nWhich one? (1-${apps.length}) `);
  prompt.close();
  const picked = apps[Number(answer.trim()) - 1];
  if (!picked) throw new SetupError("That isn't one of them. Nothing changed.");
  return path.join(start, picked.folder);
}
/** Teaches a coding agent how to set this up and extend it. */
function skill(root: string) {
  const text = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../SKILL.md"), "utf8");
  for (const home of [
    ".agents",
    ...(existsSync(path.join(root, ".claude")) || existsSync(path.join(root, "CLAUDE.md")) ? [".claude"] : []),
  ]) {
    const file = path.join(home, "skills/usethevoice/SKILL.md");
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
    console.log(`Wrote ${bold(file)}`);
  }
  console.log("Now ask your coding agent to add The Voice to this app.");
}
/** Drafts actions from functions the app already has, for a person to go through. */
async function actions(root: string, args: string[]) {
  const items = await suggest(root);
  if (!items.length)
    return console.log(
      `No functions here that would make a good action. That's fine, it uses the page itself.\n${dim("Write your own: https://usethevoice.pages.dev/docs#teach-it-about-the-site")}`,
    );
  console.log(
    `\n${items.length === 1 ? "This could be an action" : "These could be actions"}, so one call replaces a lot of clicking:`,
  );
  for (const item of items) console.log(`  ${item.name} ${dim(`${item.file}${item.risky ? ", asks first" : ""}`)}`);
  if (args.includes("--dry-run")) return;
  const typed = existsSync(path.join(root, "tsconfig.json")),
    file = `voice.actions.${typed ? "ts" : "js"}`;
  if (existsSync(path.join(root, file)))
    return console.log(`\n${bold(file)} is already there, so I left it alone. Delete it to start again.`);
  writeFileSync(path.join(root, file), draft(items, typed));
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
    dependencies?: Record<string, string>;
  };
  console.log(
    `\nWrote drafts to ${bold(file)}. Nothing uses them yet.${pkg.dependencies?.zod ? "" : ` They need zod: ${bold(`${manager(root)} ${manager(root) === "npm" ? "install" : "add"} zod`)}`}`,
  );
  console.log(
    "Delete the ones nobody would ask for, then pass the list as `actions` in voice.config.ts, <Voice /> or mountVoice().",
  );
}
async function init(start: string, args: string[]) {
  const root = await choose(start, args);
  const steps = await plan(root);
  const tool = manager(root);
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
    dependencies?: Record<string, string>;
  };
  const where = args.find(arg => arg.startsWith("--from="))?.slice(7) ?? process.env.USETHEVOICE_SPEC ?? packageSpec;
  const install = !pkg.dependencies?.usethevoice && !args.includes("--no-install");
  console.log(
    `\n${bold("The Voice")} will ${steps.changes.length || install ? "change" : "leave"} this ${names[steps.kind]} project${steps.changes.length || install ? "" : " as it is, it's already set up"}:`,
  );
  if (install)
    console.log(`  package.json ${dim(`adds usethevoice${steps.extra.length ? ", and React for its widget" : ""}`)}`);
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
    const rootFlag =
      tool === "pnpm" && existsSync(path.join(root, "pnpm-workspace.yaml"))
        ? ["-w"]
        : tool === "yarn" && workspace.workspaces && !existsSync(path.join(root, ".yarnrc.yml"))
          ? ["-W"]
          : [];
    console.log(dim(`\nInstalling with ${tool}…`));
    const result = spawnSync(tool, [tool === "npm" ? "install" : "add", ...rootFlag, where, ...steps.extra], {
      cwd: root,
      stdio: ["ignore", "ignore", "inherit"],
      shell: process.platform === "win32",
    });
    if (result.status !== 0) throw new SetupError(`${tool} couldn't install the package. Nothing else was changed.`);
    // The install rewrote package.json, so work the edits out again from what's there now.
    steps.changes = (await plan(root)).changes;
  }
  await apply(root, steps.changes);
  const map = await writeMap(root);
  console.log(
    map.screens.length
      ? `\nMapped ${map.screens.length} ${map.screens.length === 1 ? "screen" : "screens"}.`
      : "\nNo routes found, so it will work from the page itself.",
  );
  let missing = steps.needsKey;
  if (missing && process.stdin.isTTY && !args.includes("--yes")) {
    console.log(`\nIt needs a Groq key. They're free at ${bold("https://console.groq.com/keys")}`);
    const key = (await hidden(`Paste it here (hidden, saved to ${steps.envFile}): `)).replace(/^GROQ_API_KEYS?=/, "");
    if (key) {
      await saveKey(root, key, steps.envFile);
      missing = false;
    }
  }
  const folder = path.relative(start, root);
  const run = `${folder ? `cd ${folder} && ` : ""}${tool}${tool === "npm" ? " run" : ""} dev`;
  console.log(
    `\n${bold("Done.")} ${missing ? `Add GROQ_API_KEY to ${steps.envFile}, then run ${bold(run)}.` : `Run ${bold(run)}, then press Alt+V and speak.`}`,
  );
  console.log(`Write what your site is in ${bold("voice.notes.md")} so it can answer questions about it.`);
  const ready = await suggest(root).catch(() => []);
  if (ready.length)
    console.log(
      `${ready.length === 1 ? "One function" : `${ready.length} functions`} in your code could be ${ready.length === 1 ? "an action" : "actions"}, which are quicker and safer than clicking. See them with ${bold("npx usethevoice actions")}.`,
    );
  console.log(
    dim(
      `When you deploy, set GROQ_API_KEY and VOICE_SESSION_SECRET on your host${steps.host || steps.kind !== "vite" ? "" : ", and add the one API route it needs: https://usethevoice.pages.dev/docs#the-server"}.`,
    ),
  );
}
async function main() {
  const [command = "help", ...args] = process.argv.slice(2);
  const root = process.cwd();
  if (command === "init") return init(root, args);
  if (command === "scan") {
    const map = await writeMap(root);
    if (!args.includes("--quiet")) console.log(`voice.map.json has ${map.screens.length} screens.`);
    return;
  }
  if (command === "actions") return actions(root, args);
  if (command === "skill") return skill(root);
  if (command === "learn") return learn(root, args);
  if (command === "--version" || command === "-v") return console.log(own.version);
  console.log(`${bold("usethevoice")} ${own.version}

  init [folder]  add it to this project, or to the app in that folder
    --yes        don't ask questions
    --dry-run    only show what would change
  scan           read your screens again into voice.map.json
  actions        draft actions from functions you already have
  skill          teach your coding agent to set it up and extend it
  learn <url>    try tasks in your local app and keep the steps that work`);
  if (!["help", "--help", "-h"].includes(command)) process.exitCode = 1;
}
main().catch(error => {
  console.error(`\n${error instanceof Error ? error.message : error}`);
  process.exit(1);
});

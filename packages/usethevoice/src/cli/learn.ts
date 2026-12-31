import { existsSync, promises as fs, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import type { AgentState, Flow } from "../core/types.js";
import { risk } from "../core/safety.js";
import { readText } from "./scan.js";
import { SetupError } from "./init.js";

/** Turns a finished run into steps that can be reused. What was typed stays out of the file. */
export function toFlow(id: string, goal: string, state: AgentState): Flow | undefined {
  const steps = state.steps.filter(step => step.status === "worked" && step.action.operation !== "look_up");
  if (state.result !== "finished" || !steps.length || state.steps.some(step => step.status === "unsure"))
    return undefined;
  const names = (label: string) => label.replace(/^(Type|Choose) ".*?" in |^Press |^Open /, "");
  return {
    id,
    goal,
    route: steps[0].route.split(/[?#]/)[0],
    steps: steps.map(step => {
      const [name, where] = names(step.label).split(/ in (?=[^ ])/);
      const typed = ["fill", "choose", "action"].includes(step.action.operation);
      // A row's name is somebody's data. The next request brings its own.
      return {
        operation: step.action.operation,
        name,
        ...(where && !/^row /.test(where) ? { where } : {}),
        ...(typed
          ? { value: `the ${name.toLowerCase()} they gave` }
          : step.action.value
            ? { value: step.action.value }
            : {}),
      };
    }),
  };
}
interface Page {
  goto(url: string): Promise<unknown>;
  evaluate<T, A>(run: (input: A) => T | Promise<T>, input: A): Promise<T>;
  waitForFunction(run: () => unknown, input?: undefined, options?: { timeout: number }): Promise<unknown>;
  url(): string;
}
interface Browser {
  newContext(options?: {
    storageState?: string;
  }): Promise<{ newPage(): Promise<Page>; storageState(options: { path: string }): Promise<unknown> }>;
  close(): Promise<void>;
}

export async function learn(root: string, args: string[]) {
  const address = args.find(arg => !arg.startsWith("--")) ?? "http://localhost:5173";
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new SetupError("Give the address your app runs on, such as http://localhost:5173.");
  }
  // It presses real buttons, so it never runs against a live site.
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    throw new SetupError("learn only runs on your own machine. Start the app locally with test data.");
  let chromium: { launch(options: { headless: boolean }): Promise<Browser> };
  try {
    const require = createRequire(pathToFileURL(path.join(root, "package.json")));
    const name = ["playwright", "@playwright/test"].find(item => {
      try {
        require.resolve(item);
        return true;
      } catch {
        return false;
      }
    });
    if (!name) throw new Error();
    chromium = (require(name) as { chromium: typeof chromium }).chromium;
  } catch {
    throw new SetupError(
      "learn drives a real browser with Playwright. Add it first: npm install -D playwright && npx playwright install chromium",
    );
  }
  const list = path.join(root, "voice.tasks.txt");
  if (!existsSync(list))
    throw new SetupError(
      "Write the tasks to try in voice.tasks.txt, one per line, the way a person would say them. For example:\nAdd a contact called Test Person\nMark the first task as done",
    );
  const tasks = readFileSync(list, "utf8")
    .split("\n")
    .map(line => line.trim())
    .filter(line => line && !line.startsWith("#"));
  const allow = args.includes("--allow-risky");
  const browser = await chromium.launch({ headless: args.includes("--headless") });
  const flows = JSON.parse((await readText(path.join(root, "voice.flows.json"))) ?? "[]") as Flow[];
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(url.href);
    if (process.stdin.isTTY && !args.includes("--headless")) {
      const prompt = createInterface({ input: process.stdin, output: process.stdout });
      await prompt.question("Sign in if you need to, go to the first screen, then press Enter here. ");
      prompt.close();
    }
    const start = page.url();
    for (const [index, goal] of tasks.entries()) {
      const danger = risk({ kind: "button", name: goal });
      if (danger && !allow) {
        console.log(`skipped  ${goal}  (it would ${danger} something; add --allow-risky to include it)`);
        continue;
      }
      await page.goto(start);
      await page.waitForFunction(() => (window as unknown as { __usethevoice?: unknown }).__usethevoice, undefined, {
        timeout: 15_000,
      });
      const state = await page.evaluate(
        async ({ goal, allow }) => {
          const agent = (
            window as unknown as {
              __usethevoice: {
                forget(): void;
                send(goal: string): Promise<void>;
                getState(): AgentState;
                approve(): void;
                decline(): void;
                subscribe(listener: () => void): () => void;
              };
            }
          ).__usethevoice;
          agent.forget();
          const stop = agent.subscribe(() => {
            if (agent.getState().status === "approval")
              setTimeout(() => (allow || agent.getState().pending?.unsure ? agent.approve() : agent.decline()));
          });
          await agent.send(goal);
          stop();
          return agent.getState();
        },
        { goal, allow },
      );
      const flow = toFlow(`f${index + 1}`, goal, state);
      if (flow) {
        const at = flows.findIndex(item => item.goal === goal);
        if (at >= 0) flows[at] = flow;
        else flows.push(flow);
      }
      console.log(`${flow ? "saved   " : "failed  "} ${goal}${flow ? "" : `  (${state.message})`}`);
    }
  } finally {
    await browser.close();
  }
  flows.forEach((flow, i) => {
    flow.id = `f${i + 1}`;
  });
  await fs.writeFile(path.join(root, "voice.flows.json"), JSON.stringify(flows, null, 2) + "\n");
  console.log(
    `\nvoice.flows.json has ${flows.length} ${flows.length === 1 ? "task" : "tasks"}. Read it before you commit it.`,
  );
}

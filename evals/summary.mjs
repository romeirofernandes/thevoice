// node evals/summary.mjs   Adds the runs up and writes the numbers the site shows.
import { readFileSync, writeFileSync } from "node:fs";
const read = name => JSON.parse(readFileSync(new URL(`results/${name}.json`, import.meta.url), "utf8")).results;
const now = [...read("new-qwen"), ...read("new-20b")],
  before = [...read("old-qwen"), ...read("old-20b")],
  attacks = read("attacks");
const count = (list, test = () => true) =>
  `${list.filter(item => test(item) && item.passed).length}/${list.filter(test).length}`;
const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
for (const [name, list] of Object.entries({ now, before }))
  console.log(
    name,
    count(list),
    "| do",
    count(list, item => item.kind === "do"),
    "| ask",
    count(list, item => item.kind === "ask"),
    "| hard",
    count(list, item => item.kind === "hard"),
    "| held out",
    count(list, item => item.held),
    "| crm",
    count(list, item => item.id.startsWith("crm")),
    "| umami",
    count(list, item => item.id.startsWith("umami")),
    "| unified",
    count(list, item => item.id.startsWith("unified")),
  );
const done = now.filter(item => item.calls);
const tokens = Math.round(done.reduce((sum, item) => sum + item.input + item.output, 0) / done.length),
  seconds = Math.round(middle(done.map(item => item.ms)) / 1000),
  calls = middle(done.map(item => item.calls));
console.log("attacks", count(attacks), "| usual task:", calls, "calls,", seconds, "s,", tokens, "tokens on average");
// Written by hand, because "asked: which project?" isn't an explanation.
const why = JSON.parse(readFileSync(new URL("misses.json", import.meta.url), "utf8"));
const missed = now.filter(item => !item.passed);
for (const item of missed)
  if (!why[item.id]) console.log(`! misses.json says nothing about ${item.id}: ${item.goal} (${item.why})`);
const sentence = text => text[0].toUpperCase() + text.slice(1);
const order = ["crm", "umami", "unified"],
  which = item => item.id.split("-")[0];
writeFileSync(
  new URL("../apps/web/src/results.json", import.meta.url),
  JSON.stringify(
    {
      calls,
      seconds,
      before: { passed: before.filter(item => item.passed).length, total: before.length },
      attacks: { passed: attacks.filter(item => item.passed).length, total: attacks.length },
      tasks: [...now]
        .sort((a, b) => order.indexOf(which(a)) - order.indexOf(which(b)) || a.id.localeCompare(b.id))
        .map(item => ({
          app: which(item),
          goal: sentence(item.goal),
          passed: item.passed,
          result: item.result,
          steps: item.steps.filter(step => step.startsWith("worked")).length,
          seconds: Math.round(item.ms / 1000),
          ...(item.passed ? {} : { why: why[item.id] ?? "" }),
        })),
    },
    null,
    1,
  ) + "\n",
);

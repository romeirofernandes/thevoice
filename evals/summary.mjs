// node evals/summary.mjs   Adds the runs up and writes the numbers the site shows.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const at = name => new URL(`results/${name}.json`, import.meta.url);
const read = name => JSON.parse(readFileSync(at(name), "utf8")).results;
/** Every finished run called name-1, name-2 and so on. Half a run would only show the easy half. */
const runs = name =>
  [1, 2, 3, 4, 5]
    .filter(n => existsSync(at(`${name}-${n}`)))
    .map(n => read(`${name}-${n}`))
    .filter(list => list.length === 50 && list.every(item => item.result !== "crashed"));
const right = (list, test = () => true) => list.filter(item => test(item) && item.passed).length;
const count = (list, test = () => true) => `${right(list, test)}/${list.filter(test).length}`;
const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const models = { qwen: "qwen3.8-27b", "120b": "gpt-oss-120b", "20b": "gpt-oss-20b" };
const kinds = {
  do: item => item.kind === "do",
  ask: item => item.kind === "ask",
  hard: item => item.kind === "hard",
  "held out": item => item.held,
  crm: item => item.id.startsWith("crm"),
  umami: item => item.id.startsWith("umami"),
  vikunja: item => item.id.startsWith("vikunja"),
};
const print = (name, list) =>
  console.log(
    name.padEnd(16),
    count(list),
    ...Object.entries(kinds).map(([kind, test]) => `| ${kind} ${count(list, test)}`),
  );
const scores = {};
for (const [name, model] of Object.entries(models)) {
  const all = runs(name);
  all.forEach((list, i) => print(`${model} ${i + 1}`, list));
  if (all.length) scores[model] = all.map(list => right(list));
}
if (existsSync(at("20b-no-ranking"))) print("no ranking, 20b", read("20b-no-ranking"));
// The version before this one, back when the third app was Unified.
const before = [...read("first/old-qwen"), ...read("first/old-20b")],
  attacks = read("attacks");
console.log("the old version  ", count(before));

// The default model is the one the site talks about.
const main = runs("qwen"),
  done = main.flat().filter(item => item.calls);
const calls = middle(done.map(item => item.calls)),
  seconds = Math.round(middle(done.map(item => item.ms)) / 1000),
  tokens = Math.round(done.reduce((sum, item) => sum + item.input + item.output, 0) / done.length);
console.log("attacks", count(attacks), "| usual task:", calls, "calls,", seconds, "s,", tokens, "tokens on average");

// Written by hand, because "asked: which project?" isn't an explanation. Also for a task that got done while it said it didn't.
const why = JSON.parse(readFileSync(new URL("misses.json", import.meta.url), "utf8"));
const sentence = text => text[0].toUpperCase() + text.slice(1);
const order = ["crm", "umami", "vikunja"],
  which = item => item.id.split("-")[0];
const tasks = [...main[0]]
  .sort((a, b) => order.indexOf(which(a)) - order.indexOf(which(b)) || a.id.localeCompare(b.id))
  .map(item => {
    const tries = main.map(list => list.find(other => other.id === item.id)),
      passed = tries.every(other => other.passed),
      shown = tries.find(other => other.passed === passed);
    const explain = !passed || (item.kind === "do" && shown.result !== "finished");
    if (explain && !why[item.id])
      console.log(`! misses.json says nothing about ${item.id}: ${item.goal} (${shown.why})`);
    return {
      app: which(item),
      goal: sentence(item.goal),
      passed,
      result: shown.result,
      steps: shown.steps.filter(step => step.startsWith("worked")).length,
      seconds: Math.round(shown.ms / 1000),
      ...(explain ? { why: why[item.id] ?? "" } : {}),
    };
  });
writeFileSync(
  new URL("../apps/web/src/results.json", import.meta.url),
  JSON.stringify(
    {
      calls,
      seconds,
      runs: main.length,
      scores,
      before: { passed: right(before), total: before.length },
      attacks: { passed: right(attacks), total: attacks.length },
      tasks,
    },
    null,
    1,
  ) + "\n",
);

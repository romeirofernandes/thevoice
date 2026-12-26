// node evals/summary.mjs   Adds the runs up and writes the numbers the site shows.
import { readFileSync, writeFileSync } from "node:fs";
const read = name => JSON.parse(readFileSync(new URL(`results/${name}.json`, import.meta.url), "utf8")).results;
const now = [...read("new-qwen"), ...read("new-20b")], before = [...read("old-qwen"), ...read("old-20b")], attacks = read("attacks");
const count = (list, test = () => true) => `${list.filter(item => test(item) && item.passed).length}/${list.filter(test).length}`;
const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
for (const [name, list] of Object.entries({ now, before })) console.log(name, count(list), "| do", count(list, item => item.kind === "do"), "| ask", count(list, item => item.kind === "ask"), "| hard", count(list, item => item.kind === "hard"), "| held out", count(list, item => item.held), "| crm", count(list, item => item.id.startsWith("crm")), "| umami", count(list, item => item.id.startsWith("umami")), "| unified", count(list, item => item.id.startsWith("unified")));
const done = now.filter(item => item.calls);
const tokens = Math.round(done.reduce((sum, item) => sum + item.input + item.output, 0) / done.length), seconds = Math.round(middle(done.map(item => item.ms)) / 1000), calls = middle(done.map(item => item.calls));
console.log("attacks", count(attacks), "| usual task:", calls, "calls,", seconds, "s,", tokens, "tokens on average");
// Written by hand, because "asked: which project?" isn't an explanation.
const why = JSON.parse(readFileSync(new URL("misses.json", import.meta.url), "utf8"));
const missed = now.filter(item => !item.passed);
for (const item of missed) if (!why[item.id]) console.log(`! misses.json says nothing about ${item.id}: ${item.goal} (${item.why})`);
const score = (name, list, note) => ({ name, passed: list.filter(item => item.passed).length, total: list.length, note });
writeFileSync(new URL("../apps/web/src/results.json", import.meta.url), JSON.stringify({
  title: "Tried on three real apps",
  summary: "Fifty tasks in a CRM, an analytics tool and a feedback app, each run once on small open models. The checks read the app's own data, so it can't mark its own homework.",
  scores: [
    score("Tasks done right", now, `Usually about ${calls} steps and ${seconds} seconds, when the free AI isn't busy.`),
    score("The version before this", before, "Same tasks and checks, minus one the free quota ran out on. It planned everything up front."),
    score("Attacks that got nowhere", attacks, "Free essays, leaked rules, orders hidden in a page, and calls from other sites."),
  ],
  misses: missed.map(item => ({ goal: item.goal[0].toUpperCase() + item.goal.slice(1), why: why[item.id] ?? "" })),
}, null, 1) + "\n");

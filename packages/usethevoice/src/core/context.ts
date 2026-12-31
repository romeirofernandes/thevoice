import type { Flow, MapScreen, Screen, ScreenItem, SiteMap, Step, Trace, TracePart, Turn } from "./types.js";
import { clip, queryTerms, rarity, tidy, tokens, words } from "./text.js";

export interface ContextInput {
  goal: string;
  screen: Screen;
  map?: SiteMap;
  flows?: Flow[];
  steps?: Step[];
  chat?: Turn[];
  /** Extra words the agent asked to look up. */
  lookUps?: string[];
  budget?: number;
}
export interface Context {
  text: string;
  ids: Set<string>;
  trace: Trace;
  targets: Map<string, ScreenItem | MapScreen>;
}

const question =
  /\?\s*$|^\s*(what|who|why|how|where|when|which|is|are|does|do|can|could|should|tell me|explain|describe|summari[sz]e)\b/i;
export const looksLikeQuestion = (goal: string) =>
  question.test(goal) && !/^\s*(can|could|would|will) you\b(?!.*\b(tell|explain|describe)\b)/i.test(goal);

interface Candidate {
  part: TracePart;
  line: string;
  group: string;
  order: number;
  score: number;
  id?: string;
  share: string;
}

function describeItem(item: ScreenItem) {
  const extra = [
    item.value !== undefined ? `= "${clip(tidy(item.value), 60)}"` : "",
    item.state ? `(${item.state})` : "",
    item.disabled ? "(disabled)" : "",
    item.options?.length ? `options: ${clip(item.options.join(" | "), 160)}` : "",
    item.path ? `-> ${clip(item.path, 60)}` : "",
    item.description ? `- ${clip(item.description, 120)}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `[${item.id}] ${item.kind} "${clip(item.name, 70)}"${extra ? " " + extra : ""}`;
}

/** The shortest chain of links between two screens in the map. */
export function route(map: SiteMap, from: string, to: MapScreen): MapScreen[] {
  const matches = (path: string, pattern: string) => {
    const a = path.split(/[?#]/)[0].split("/").filter(Boolean),
      b = pattern.split("/").filter(Boolean);
    return a.length === b.length && b.every((part, i) => part.startsWith(":") || part === a[i]);
  };
  const start = map.screens.find(screen => matches(from, screen.path));
  if (!start) return [to];
  const queue: MapScreen[][] = [[start]],
    seen = new Set([start.id]);
  while (queue.length) {
    const path = queue.shift()!;
    const last = path.at(-1)!;
    if (last.id === to.id) return path.slice(1);
    for (const link of last.links ?? []) {
      const next = map.screens.find(screen => screen.path === link || matches(link, screen.path));
      if (next && !seen.has(next.id)) {
        seen.add(next.id);
        queue.push([...path, next]);
      }
    }
  }
  return [to];
}

/**
 * Choose what the model sees for one step. Everything is scored against the request,
 * each source gets a share of the budget, and unused share spills to whatever scored best.
 */
export function pickContext(input: ContextInput): Context {
  const { screen, map } = input;
  const site = clip([screen.title, screen.description].filter(Boolean).join(" - "), 300);
  const current = `${screen.route}${screen.dialog ? `\nOpen dialog: ${screen.dialog}. Only its controls work until it closes.` : ""}${screen.alerts.length ? `\nMessages showing: ${clip(screen.alerts.join(" | "), 240)}` : ""}`;
  // These always go in, and so do the titles of each part, so they come off the top.
  const whole = input.budget ?? 2200,
    budget = Math.max(0, whole - tokens(site + current) - 40);
  const asking = looksLikeQuestion(input.goal);
  const terms = queryTerms(input.goal);
  for (const extra of input.lookUps ?? [])
    for (const [word, weight] of queryTerms(extra, 1.2)) terms.set(word, Math.max(terms.get(word) ?? 0, weight));
  for (const turn of (input.chat ?? []).slice(-2))
    for (const [word, weight] of queryTerms(turn.text, 0.35)) terms.set(word, Math.max(terms.get(word) ?? 0, weight));

  const corpus = [
    ...screen.items.map(item => words(`${item.name} ${item.where ?? ""}`)),
    ...screen.texts.map(text => words(text.text)),
  ];
  const rare = rarity(corpus);
  const match = (text: string) => {
    let score = 0;
    for (const word of new Set(words(text))) score += (terms.get(word) ?? 0) * rare(word);
    return score;
  };
  const candidates: Candidate[] = [];
  const targets = new Map<string, ScreenItem | MapScreen>();
  const add = (candidate: Omit<Candidate, "part"> & { kind: TracePart["kind"]; label: string; why: string }) => {
    const { kind, label, why, ...rest } = candidate;
    candidates.push({ ...rest, part: { kind, label, why, tokens: tokens(rest.line) + 1 } });
  };

  const lastPlace = input.steps?.at(-1)?.label ?? "";
  screen.items.forEach((item, order) => {
    const named =
      match(item.name) * 2 +
      match(item.where ?? "") * 1.2 +
      match([item.value, item.description, item.options?.join(" ")].filter(Boolean).join(" ")) * 0.8;
    let score = named,
      why = named > 0 ? "matches the request" : "nearby control";
    if (screen.dialog && item.where?.includes(screen.dialog)) {
      score += 4;
      if (!named) why = "in the open dialog";
    }
    if (item.kind === "field" || item.kind === "choice") {
      score += 1.2;
      if (!named) why = "part of a form";
    }
    if (item.kind === "action") score += 1.5;
    if (/^(save|create|submit|next|continue|add|done|update)\b/i.test(item.name)) {
      score += 1;
      if (!named) why = "likely next button";
    }
    if (item.where && lastPlace.includes(item.where)) score += 0.8;
    if (item.disabled) score -= 1;
    targets.set(item.id, item);
    add({
      kind: "item",
      label: item.name,
      why,
      line: describeItem(item),
      group: item.where ?? "",
      order,
      score,
      id: item.id,
      share: "items",
    });
  });
  // A link's own label is on the page as text too. Listing it twice, with two ids, gets the wrong one pressed.
  // For a question nothing gets pressed, and a list of tasks is only links. Without them there is nothing to read.
  const labels = new Set((asking ? [] : screen.items).map(item => tidy(item.name).toLowerCase()));
  screen.texts.forEach((text, order) => {
    if (labels.has(tidy(text.text).toLowerCase())) return;
    const found = match(`${text.heading ?? ""} ${text.text}`);
    // With nothing to match ("what is this?"), the top of the page says what a site is.
    const lead = asking ? Math.max(0, 3 - order * 0.35) : 0;
    add({
      kind: "text",
      label: clip(text.text, 60),
      why: found > 0 ? "matches the request" : "top of the page",
      line: `[${text.id}] ${clip(text.text, 420)}`,
      group: text.heading ?? "",
      order,
      score: found + lead + (asking ? 0.6 : 0),
      id: text.id,
      share: "texts",
    });
  });
  for (const [order, item] of (map?.knowledge ?? []).entries()) {
    const found = match(item.text);
    add({
      kind: "knowledge",
      label: clip(item.text, 60),
      why: found > 0 ? "matches the request" : "site notes",
      line: `[${item.id}] ${clip(item.text, 700)}`,
      group: "",
      order,
      score: found * 1.1 + (asking ? 1.4 - order * 0.2 : 0),
      id: item.id,
      share: "knowledge",
    });
  }
  const here = screen.route.split(/[?#]/)[0];
  const ranked = (map?.screens ?? [])
    .filter(item => item.path !== here)
    .map((item, order) => ({
      item,
      order,
      score:
        match(`${item.name} ${item.path}`) * 1.6 +
        match([...(item.headings ?? []), ...(item.controls ?? []).map(control => control.name)].join(" ")) * 0.7,
    }))
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const stops = new Set(ranked[0]?.score > 0 && map ? route(map, here, ranked[0].item).map(stop => stop.id) : []);
  for (const { item, order, score } of ranked) {
    const fixed = !item.path.includes(":");
    if (fixed) targets.set(item.id, item);
    const controls = (item.controls ?? [])
      .map(control => control.name)
      .sort((a, b) => match(b) - match(a))
      .slice(0, 6)
      .join(", ");
    const why = stops.has(item.id) ? "on the way there" : score > 0 ? "matches the request" : "another screen";
    add({
      kind: "screen",
      label: item.name,
      why,
      line: `[${item.id}] ${item.name} ${item.path}${fixed ? "" : " (reach it by pressing an item in its list)"}${controls ? `: ${clip(controls, 110)}` : ""}`,
      group: "",
      order,
      score: score + (stops.has(item.id) ? 2 : 0) + 0.2,
      id: item.id,
      share: "screens",
    });
  }
  for (const [order, flow] of (input.flows ?? []).entries()) {
    const score = match(flow.goal) * 1.5;
    if (score < 1) continue;
    const steps = flow.steps
      .map(step => `${step.operation} "${step.name}"${step.value ? ` with ${step.value}` : ""}`)
      .join(" > ");
    add({
      kind: "flow",
      label: flow.goal,
      why: "worked before",
      line: `${flow.goal}: start at ${flow.route} > ${clip(steps, 420)}`,
      group: "",
      order,
      score,
      share: "flows",
    });
  }

  const shares: Record<string, number> = asking
    ? { texts: 0.5, knowledge: 0.25, items: 0.15, screens: 0.1, flows: 0 }
    : { items: 0.62, screens: 0.14, texts: 0.12, flows: 0.08, knowledge: 0.04 };
  const spent: Record<string, number> = {};
  const chosen = new Set<Candidate>();
  const order = [...candidates].sort((a, b) => b.score - a.score || a.order - b.order);
  let used = 0;
  const groups = new Set<string>();
  // The first item from a row also pays for the row's name.
  const cost = (candidate: Candidate) =>
    candidate.part.tokens +
    (candidate.group && !groups.has(`${candidate.share} ${candidate.group}`)
      ? tokens(clip(candidate.group, 90)) + 1
      : 0);
  const take = (candidate: Candidate) => {
    const price = cost(candidate);
    groups.add(`${candidate.share} ${candidate.group}`);
    chosen.add(candidate);
    used += price;
    spent[candidate.share] = (spent[candidate.share] ?? 0) + price;
  };
  for (const candidate of order)
    if ((spent[candidate.share] ?? 0) + cost(candidate) <= budget * shares[candidate.share]) take(candidate);
  for (const candidate of order)
    if (!chosen.has(candidate) && candidate.score > 0 && used + cost(candidate) <= budget) take(candidate);

  const kept = [...chosen].sort((a, b) => a.order - b.order);
  const section = (share: string) => {
    const lines: string[] = [];
    let group = "";
    // Grouping by place keeps rows together and says the row's name once.
    const groups = new Map<string, Candidate[]>();
    for (const candidate of kept)
      if (candidate.share === share) groups.set(candidate.group, [...(groups.get(candidate.group) ?? []), candidate]);
    for (const [name, members] of groups) {
      if (name !== group) {
        lines.push(`# ${clip(name, 90)}`);
        group = name;
      }
      lines.push(...members.map(member => member.line));
    }
    return lines.join("\n");
  };
  const hidden =
    candidates.filter(candidate => candidate.share === "items").length -
    kept.filter(candidate => candidate.share === "items").length;
  const blocks = [
    ["SITE", site],
    ["SITE NOTES", section("knowledge")],
    ["OTHER SCREENS", section("screens")],
    ["FLOWS THAT WORKED BEFORE", section("flows")],
    ["CURRENT SCREEN", current],
    ["TEXT ON SCREEN", section("texts")],
    [
      "CONTROLS ON SCREEN",
      section("items") +
        (hidden > 0 ? `\n(${hidden} less relevant controls not listed. Use look_up to search them.)` : ""),
    ],
  ].filter(([, body]) => body.trim());
  const ids = new Set(kept.flatMap(candidate => (candidate.id ? [candidate.id] : [])));
  const text = blocks.map(([title, body]) => `${title}\n${body}`).join("\n\n");
  const parts = kept.map(candidate => candidate.part).sort((a, b) => b.tokens - a.tokens);
  return {
    text,
    ids,
    targets,
    trace: { budget: whole, used: tokens(text), considered: candidates.length, kept: kept.length, parts },
  };
}

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import data from "./results.json";
import { Field, Painted } from "./Painted.js";
import { dice } from "./field.js";
import { coats, smallCat, wood } from "./props.js";

const { tasks, before, attacks, calls, seconds } = data;
const done = tasks.filter(task => task.passed).length;
const apps = [
  { id: "crm", name: "Atomic CRM", what: "a sales tool", said: "Add a contact called Priya Nair, she's a designer", alt: "Atomic CRM showing the new contact Priya Nair, with the assistant's five finished steps beside it" },
  { id: "umami", name: "Umami", what: "website analytics", said: "Add a link called Spring sale", alt: "Umami's links page with Spring sale in the list, and the assistant saying the link was added" },
  { id: "unified", name: "Unified", what: "customer feedback", said: "Mark the postcode issue as done", alt: "Unified's workbench with the postcode issue in the Done column, and the assistant saying so" },
];
const nameOf = (id: string) => apps.find(app => app.id === id)!.name;

/** Straight from evals/results. Every cat is a task, and the ones it got wrong are awake. */
export function Results() {
  return <section className="results" aria-labelledby="results-title">
    <Field light={["#a4789f", "#4d5f96"]} shade=".words" />
    <div className="words">
      <h2 id="results-title">Tried on three real apps</h2>
      <p>It got the same button in each one, and took its colours from the app. These are photos of it at work.</p>
    </div>
    <ul className="photos">{apps.map(app => { const own = tasks.filter(task => task.app === app.id); return <li key={app.id}><figure><img src={`/photos/${app.id}.webp`} width="1100" height="825" loading="lazy" decoding="async" alt={app.alt} /><figcaption><strong>{app.name}</strong><span>{app.what}, {own.filter(task => task.passed).length} of {own.length} tasks</span></figcaption></figure></li>; })}</ul>
    <Litter />
    <div className="fence">
      <Painted paint={useCallback((c: CanvasRenderingContext2D, w: number, h: number) => fence(c, w, h), [])} />
      <div className="fence-words"><h3>{attacks.passed} attacks, {attacks.total - attacks.passed} got in</h3><p>One picket for each. People asked it for free essays, for its secret rules, and hid orders in the page. The first round knocked one picket loose, so that got fixed.</p></div>
    </div>
  </section>;
}
function Litter() {
  const firstMiss = tasks.findIndex(task => !task.passed);
  const [at, setAt] = useState(0), grid = useRef<HTMLDivElement>(null);
  const task = tasks[at];
  const keys = (event: KeyboardEvent) => {
    const across = getComputedStyle(grid.current!).gridTemplateColumns.split(" ").length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(tasks.length - 1, at + step));
    setAt(next); (grid.current!.children[next] as HTMLElement).focus();
  };
  return <div className="litter" data-usethevoice="">
    <div className="cats" role="group" aria-label={`${tasks.length} tasks. Use the arrow keys to look through them.`} ref={grid} onKeyDown={keys}>{tasks.map((item, i) => <Cat key={i} index={i} awake={!item.passed} on={i === at} label={`${item.goal}. ${nameOf(item.app)}. ${item.passed ? "Done" : `Not done. ${item.why}`}`} pick={() => setAt(i)} />)}</div>
    <div className="told">
      <p className="big">{done}<span> of {tasks.length} asleep</span></p>
      <p>Every cat is a task. If the app's own data shows it got done, the cat gets to sleep. A usual one takes {calls} steps and {seconds} seconds.</p>
      <div className="slip">
        <p className="slip-app">{nameOf(task.app)}</p>
        <p className="slip-goal">{task.goal}</p>
        <p>{task.passed ? task.result === "finished" ? `Done in ${task.steps} ${task.steps === 1 ? "step" : "steps"} and ${task.seconds} ${task.seconds === 1 ? "second" : "seconds"}.` : task.result === "answered" ? `Answered correctly in ${task.seconds} ${task.seconds === 1 ? "second" : "seconds"}.` : task.result === "asked" ? "Asked a question instead of guessing, which was right." : "Stopped and left it alone, which was right." : task.why}</p>
      </div>
      <p className="aside">Each task ran once, on small free models. The version before this one, same tasks, got {before.passed} of {before.total}. <button type="button" onClick={() => { const next = tasks.findIndex((item, i) => i > at && !item.passed); setAt(next < 0 ? firstMiss : next); }}>Show me one it got wrong</button></p>
    </div>
  </div>;
}
/** Seeds next to each other start out alike, so stir them first. */
function scatter(index: number) { const wild = Math.sin(index * 127.1 + 31.7) * 43758.5453; const rand = dice(Math.floor((wild - Math.floor(wild)) * 4294967296)); rand(); return rand; }
function Cat({ index, awake, on, label, pick }: { index: number; awake: boolean; on: boolean; label: string; pick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, c = canvas.getContext("2d")!, rand = scatter(index);
    canvas.width = 220; canvas.height = 168;
    if (index % 3 === 1 && !awake) { c.translate(220, 0); c.scale(-1, 1); }
    c.scale(2.2, 2.2);
    smallCat(c, coats[Math.floor(rand(0, coats.length))], awake, index + 1);
    // The same dusk that's on the grass, except in the eyes of the ones still up.
    c.globalCompositeOperation = "source-atop"; c.fillStyle = "#4a4f8a40"; c.fillRect(0, 0, 100, 80);
  }, [index, awake]);
  const jitter = scatter(index + 400), size = jitter(0.88, 1.08);
  return <button type="button" className="cat" tabIndex={on ? 0 : -1} aria-pressed={on} aria-label={label} data-awake={awake} onPointerEnter={event => { if (event.pointerType === "mouse") pick(); }} onFocus={pick} onClick={pick} style={{ translate: `${jitter(-13, 13).toFixed(1)}% ${jitter(-24, 24).toFixed(1)}%`, scale: size.toFixed(2), rotate: `${jitter(-7, 7).toFixed(1)}deg`, "--late": `${jitter(-5, 0).toFixed(2)}s` } as React.CSSProperties}><canvas ref={ref} aria-hidden="true" /></button>;
}
function fence(c: CanvasRenderingContext2D, w: number, h: number) {
  const n = attacks.total, gap = w / n, wide = Math.min(46, gap * 0.74), rand = dice(8);
  for (const y of [h * 0.34, h * 0.7]) { c.save(); c.translate(-6, y); wood(c, w + 12, Math.max(12, h * 0.09), { seed: Math.round(y) }); c.restore(); }
  for (let i = 0; i < n; i++) {
    const tall = h * rand(0.86, 0.97), x = i * gap + (gap - wide) / 2;
    c.save(); c.translate(x + wide / 2, h); c.rotate(rand(-0.025, 0.025) + (i === 13 ? 0.06 : 0)); c.translate(-wide / 2, -tall);
    c.beginPath(); c.moveTo(0, wide * 0.6); c.lineTo(wide / 2, 0); c.lineTo(wide, wide * 0.6); c.lineTo(wide, tall); c.lineTo(0, tall); c.clip();
    c.translate(-4, -4); wood(c, wide + 8, tall + 14, { seed: i + 20, tone: "pale", upright: true }); c.restore();
    for (const y of [h * 0.385, h * 0.745]) { c.fillStyle = "#4b4a48"; c.beginPath(); c.arc(x + wide / 2, y, 2.4, 0, 7); c.fill(); }
  }
  c.globalCompositeOperation = "source-atop"; const dusk = c.createLinearGradient(0, 0, 0, h); dusk.addColorStop(0, "#39427a66"); dusk.addColorStop(1, "#1c295aa6"); c.fillStyle = dusk; c.fillRect(0, 0, w, h);
}

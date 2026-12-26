import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import data from "./results.json";
import { Edge, Field } from "./Painted.js";
import { dice } from "./field.js";
import { catPicture } from "./meadow.js";

const { tasks, before, calls, seconds } = data;
const done = tasks.filter(task => task.passed).length;
const apps = [
  { id: "crm", name: "Atomic CRM", what: "a sales tool", said: "Add a contact called Priya Nair, she's a designer", alt: "Atomic CRM showing the new contact Priya Nair, with the assistant's five finished steps beside it" },
  { id: "umami", name: "Umami", what: "website analytics", said: "Add a link called Spring sale", alt: "Umami's links page with Spring sale in the list, and the assistant saying the link was added" },
  { id: "unified", name: "Unified", what: "customer feedback", said: "Mark the postcode issue as done", alt: "Unified's workbench with the postcode issue in the Done column, and the assistant saying so" },
];
const nameOf = (id: string) => apps.find(app => app.id === id)!.name;

/** Straight from evals/results. */
export function Results() {
  return <>
    <section className="results" aria-labelledby="results-title">
      <div className="words">
        <h2 id="results-title">Tried on three real apps</h2>
        <p>Same button in each one, and it took its colours from the app. The screens are staged, the scores aren't.</p>
      </div>
      <ul className="photos">{apps.map(app => { const own = tasks.filter(task => task.app === app.id); return <li key={app.id}><figure><img src={`/photos/${app.id}.webp`} width="1100" height="825" loading="lazy" decoding="async" alt={app.alt} /><figcaption><q>{app.said}</q><span>{app.name}, {app.what}. {own.filter(task => task.passed).length} of {own.length} tasks done.</span></figcaption></figure></li>; })}</ul>
    </section>
    <Nap />
  </>;
}
/** Every cat is a task. The ones it got wrong are awake. */
function Nap() {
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
  return <section className="painting nap" aria-labelledby="nap-title">
    <Field /><Edge side="top" seed={5} /><Edge side="bottom" seed={14} />
    <div className="pitch">
      <h2 id="nap-title">{done} of {tasks.length} got to&nbsp;sleep.</h2>
      <p>Every cat is a task. If the app's own data shows it got done, the cat gets its nap. The {tasks.length - done} on yellow are still up. A usual one takes {calls} steps and {seconds} seconds.</p>
    </div>
    <div className="cats" data-usethevoice="" role="group" aria-label={`${tasks.length} tasks. Use the arrow keys to look through them.`} ref={grid} onKeyDown={keys}>{tasks.map((item, i) => <Napper key={i} index={i} awake={!item.passed} on={i === at} label={`${item.goal}. ${nameOf(item.app)}. ${item.passed ? "Done" : `Not done. ${item.why}`}`} pick={() => setAt(i)} />)}</div>
    <div className="bar slip" data-usethevoice="">
      <p className="asked-for">{nameOf(task.app)}<span>{task.goal}</span></p>
      <p>{task.passed ? task.result === "finished" ? `Done in ${task.steps} ${task.steps === 1 ? "step" : "steps"} and ${task.seconds} ${task.seconds === 1 ? "second" : "seconds"}.` : task.result === "answered" ? `Answered correctly in ${task.seconds} ${task.seconds === 1 ? "second" : "seconds"}.` : task.result === "asked" ? "Asked a question instead of guessing, which was right." : "Stopped and left it alone, which was right." : task.why}</p>
      <button type="button" onClick={() => { const next = tasks.findIndex((item, i) => i > at && !item.passed); setAt(next < 0 ? firstMiss : next); }}>Show me one it got wrong</button>
    </div>
    <p className="aside">Each task ran once, on small free models. The version before this one got {before.passed} of {before.total} on the same tasks.</p>
  </section>;
}
/** Seeds next to each other start out alike, so stir them first. */
function scatter(index: number) { const wild = Math.sin(index * 127.1 + 31.7) * 43758.5453; const rand = dice(Math.floor((wild - Math.floor(wild)) * 4294967296)); rand(); return rand; }
// The hero's own cat. Drawn once asleep and once awake, then copied.
const pictures: Partial<Record<"asleep" | "awake", HTMLCanvasElement>> = {};
function Napper({ index, awake, on, label, pick }: { index: number; awake: boolean; on: boolean; label: string; pick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, picture = pictures[awake ? "awake" : "asleep"] ??= catPicture(300, awake), c = canvas.getContext("2d")!;
    canvas.width = picture.width; canvas.height = picture.height;
    c.drawImage(picture, 0, 0);
  }, [index, awake]);
  const jitter = scatter(index + 400);
  return <button type="button" className="cat" tabIndex={on ? 0 : -1} aria-pressed={on} aria-label={label} data-awake={awake} onPointerEnter={event => { if (event.pointerType === "mouse") pick(); }} onFocus={pick} onClick={pick} style={{ translate: `${jitter(-9, 9).toFixed(1)}% ${jitter(-14, 14).toFixed(1)}%`, rotate: `${jitter(-5, 7).toFixed(1)}deg`, "--late": `${jitter(-5, 0).toFixed(2)}s` } as React.CSSProperties}><canvas ref={ref} aria-hidden="true" /></button>;
}

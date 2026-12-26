import { useRef, useState, type KeyboardEvent } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import data from "./results.json";
import { Edge, Field } from "./Painted.js";
import { dice } from "./field.js";
import cat from "./paint/cat.webp";
import catAwake from "./paint/cat-awake.webp";
import catSide from "./paint/cat-side.webp";
import catSideAwake from "./paint/cat-side-awake.webp";

const { tasks, before, calls, seconds } = data;
const done = tasks.filter(task => task.passed).length;
const apps = [{ id: "all", name: "All" }, { id: "crm", name: "Atomic CRM" }, { id: "umami", name: "Umami" }, { id: "unified", name: "Unified" }];
const nameOf = (id: string) => apps.find(app => app.id === id)!.name, inApp = (app: string) => tasks.map((task, i) => i).filter(i => app === "all" || tasks[i].app === app);

/** Straight from evals/results. Every cat is a task. The ones it got wrong are awake. */
export function Results() {
  const [app, setApp] = useState("all"), [at, setAt] = useState(0), grid = useRef<HTMLDivElement>(null);
  const task = tasks[at];
  const choose = (next: string) => { setApp(next); if (next !== "all" && task.app !== next) setAt(inApp(next)[0]); };
  const miss = () => {
    // An app with nothing wrong in it can't show one, so look through all of them.
    let missed = inApp(app).filter(i => !tasks[i].passed);
    if (!missed.length) { setApp("all"); missed = inApp("all").filter(i => !tasks[i].passed); }
    setAt(missed.find(i => i > at) ?? missed[0]);
  };
  const keys = (event: KeyboardEvent) => {
    const across = getComputedStyle(grid.current!).gridTemplateColumns.split(" ").length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(tasks.length - 1, at + step));
    setAt(next); (grid.current!.children[next] as HTMLElement).focus();
  };
  return <section className="painting nap" aria-labelledby="nap-title">
    <Field /><Edge side="top" flip /><Edge side="bottom" />
    <div className="pitch">
      <h2 id="nap-title">{done} of {tasks.length} got to&nbsp;sleep.</h2>
      <p>Every cat is a task in one of three real apps. If the app's own data shows it got done, the cat gets its nap. The {tasks.length - done} on yellow are still up. A usual one takes {calls} steps and {seconds} seconds.</p>
    </div>
    <Tabs value={app} onValueChange={choose} sound className="apps"><TabsList className="tab-list" aria-label="Which app">{apps.map(item => { const own = inApp(item.id); return <TabsTrigger key={item.id} value={item.id} className="tab" indicatorClassName="tab-pill" labelClassName="tab-on">{item.name}<span className="score">{own.filter(i => tasks[i].passed).length}/{own.length}</span></TabsTrigger>; })}</TabsList></Tabs>
    <div className="cats" data-usethevoice="" role="group" aria-label={`${tasks.length} tasks. Use the arrow keys to look through them.`} ref={grid} onKeyDown={keys}>{tasks.map((item, i) => <Napper key={i} index={i} awake={!item.passed} on={i === at} faded={app !== "all" && item.app !== app} label={`${item.goal}. ${nameOf(item.app)}. ${item.passed ? "Done" : `Not done. ${item.why}`}`} pick={() => setAt(i)} />)}</div>
    <div className="bar slip" data-usethevoice="">
      <p className="asked-for">{nameOf(task.app)}<span>{task.goal}</span></p>
      <p>{task.passed ? task.result === "finished" ? `Done in ${task.steps} ${task.steps === 1 ? "step" : "steps"} and ${task.seconds} ${task.seconds === 1 ? "second" : "seconds"}.` : task.result === "answered" ? `Answered correctly in ${task.seconds} ${task.seconds === 1 ? "second" : "seconds"}.` : task.result === "asked" ? "Asked a question instead of guessing, which was right." : "Stopped and left it alone, which was right." : task.why}</p>
      <button type="button" onClick={miss}>Show me one it got wrong</button>
    </div>
    <p className="aside">Each task ran once, on small free models. The version before this one got {before.passed} of {before.total} on the same tasks.</p>
  </section>;
}
/** Seeds next to each other start out alike, so stir them first. */
function scatter(index: number) { const wild = Math.sin(index * 127.1 + 31.7) * 43758.5453; const rand = dice(Math.floor((wild - Math.floor(wild)) * 4294967296)); rand(); return rand; }
const pictures = { front: [cat, catAwake], side: [catSide, catSideAwake] };
function Napper({ index, awake, on, faded, label, pick }: { index: number; awake: boolean; on: boolean; faded: boolean; label: string; pick: () => void }) {
  const jitter = scatter(index + 400), place = `${jitter(-9, 9).toFixed(1)}% ${jitter(-14, 14).toFixed(1)}%`, turn = `${jitter(-5, 7).toFixed(1)}deg`, late = `${jitter(-5, 0).toFixed(2)}s`;
  // Never two of the same next to each other.
  const pose = (index + Math.floor(index / 10)) % 2 ? "side" : "front";
  return <button type="button" className="cat" data-pose={pose} tabIndex={on ? 0 : -1} aria-pressed={on} aria-label={label} data-awake={awake} data-faded={faded} onPointerEnter={event => { if (event.pointerType === "mouse" && !faded) pick(); }} onFocus={pick} onClick={pick} style={{ translate: place, rotate: pose === "side" ? "0deg" : turn, "--late": late } as React.CSSProperties}><img src={pictures[pose][awake ? 1 : 0]} width="312" height="190" alt="" loading="lazy" decoding="async" /></button>;
}

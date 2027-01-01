import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import data from "./results.json";
import { Edge, Field } from "./Painted.js";
import { dice } from "./field.js";
import back from "./paint/cat.webp";
import curl from "./paint/cat-curl.webp";
import flop from "./paint/cat-flop.webp";
import loaf from "./paint/cat-loaf.webp";
import side from "./paint/cat-side.webp";
import up from "./paint/cat-up.webp";

const { tasks, before, calls, seconds, scores: models } = data;
type Task = (typeof tasks)[number];
const done = tasks.filter(task => task.passed).length,
  missed = tasks.length - done;
const names: Record<string, string> = { crm: "Atomic CRM", umami: "Umami", vikunja: "Vikunja" };
const scores = Object.entries(names)
  .map(([id, name]) => {
    const own = tasks.filter(task => task.app === id);
    return `${name} ${own.filter(task => task.passed).length} of ${own.length}`;
  })
  .join(", ");
const [big, small] = [models["gpt-oss-120b"][0], models["gpt-oss-20b"][0]],
  backups = big === small ? `${big} each` : `${big} and ${small}`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const outcome = (task: Task) =>
  !task.passed || task.why
    ? task.why
    : task.result === "finished"
      ? `Done in ${plural(task.steps, "step")} and ${plural(task.seconds, "second")}.`
      : task.result === "answered"
        ? `Answered correctly in ${plural(task.seconds, "second")}.`
        : task.result === "asked"
          ? "Asked a question instead of guessing, which was right."
          : "Stopped and left it alone, which was right.";

/** Straight from evals/results. Every cat is a task. The ones it got wrong are awake. */
export function Results() {
  const [at, setAt] = useState(0),
    grid = useRef<HTMLDivElement>(null);
  // The card follows once the pointer settles, so sweeping across a row doesn't flash every cat on the way.
  const [shown, setShown] = useState(at);
  useEffect(() => {
    const timer = setTimeout(() => setShown(at), 60);
    return () => clearTimeout(timer);
  }, [at]);
  const task = tasks[shown],
    cat = cats[shown];
  const miss = () => {
    const wrong = tasks.flatMap((item, i) => (item.passed ? [] : [i]));
    if (wrong.length) setAt(wrong.find(i => i > at) ?? wrong[0]);
  };
  const keys = (event: KeyboardEvent) => {
    const across = getComputedStyle(grid.current!).gridTemplateColumns.split(" ").length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(tasks.length - 1, at + step));
    setAt(next);
    (grid.current!.children[next] as HTMLElement).focus();
  };
  return (
    <section className="painting nap" aria-labelledby="nap-title">
      <Field />
      <Edge side="top" flip />
      <Edge side="bottom" />
      <div className="pitch">
        <h2 id="nap-title">
          {done} of {tasks.length} got to&nbsp;sleep.
        </h2>
        <p>
          Every cat is a task in one of three real apps. If the app’s own data shows it got done, the cat gets its nap.{" "}
          {missed === 1
            ? "The one sitting up is the one it got wrong."
            : `The ${missed} sitting up are the ones it got wrong.`}
        </p>
      </div>
      <div
        className="cats"
        data-usethevoice=""
        role="group"
        aria-label={`${tasks.length} tasks. Use the arrow keys to look through them.`}
        ref={grid}
        onKeyDown={keys}
      >
        {tasks.map((item, i) => (
          <Napper
            key={i}
            cat={cats[i]}
            on={i === at}
            label={`${item.goal}. ${names[item.app]}. ${item.passed ? "Done" : `Not done. ${item.why}`}`}
            pick={() => setAt(i)}
          />
        ))}
      </div>
      <Slip>
        <div className="slip-cat" aria-hidden="true">
          <Swap id={shown} from={{ scale: 0.8, y: 14 }}>
            <img
              src={cat.picture}
              width="400"
              height="244"
              alt=""
              style={{ scale: cat.flipped ? "-1 1" : undefined }}
            />
          </Swap>
        </div>
        <Swap id={shown} className="asked-for">
          {names[task.app]}
          <span>{task.goal.replace(/'/g, "’")}</span>
        </Swap>
        <Swap id={shown} className={task.passed ? "outcome" : "outcome missed"} late={0.04}>
          <HugeiconsIcon icon={task.passed ? Tick02Icon : Alert02Icon} size={19} strokeWidth={2} />
          <span>{outcome(task)?.replace(/'/g, "’")}</span>
        </Swap>
        <button type="button" onClick={miss}>
          {missed === 1 ? "Show me the one it got wrong" : "Show me one it got wrong"}
        </button>
      </Slip>
      <p className="aside">
        {scores}. A usual one takes {calls} steps and {seconds} seconds. That’s one run on Qwen 3.8 27B, a small free
        model. The two backup models got {backups}. The first version of this got {before.passed} of {before.total}.
      </p>
    </section>
  );
}
const out = [0.23, 1, 0.32, 1] as const;
/** The card under the cats. It grows and shrinks to fit whatever's in it. */
function Slip({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null),
    [height, setHeight] = useState<number>(),
    still = useReducedMotion();
  useEffect(() => {
    const watch = new ResizeObserver(() => setHeight(inner.current!.offsetHeight));
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <motion.div
      className="bar slip"
      data-usethevoice=""
      initial={false}
      animate={{ height: height ?? "auto" }}
      transition={still ? { duration: 0 } : { type: "spring", duration: 0.4, bounce: 0.12 }}
    >
      <div className="slip-inner" ref={inner}>
        {children}
      </div>
    </motion.div>
  );
}
/** The old one leaves while the new one arrives, in the same spot. Quick, because people sweep across the cats. */
function Swap({
  id,
  className = "",
  from = { y: 10 },
  late = 0,
  children,
}: {
  id: number;
  className?: string;
  from?: { y: number; scale?: number };
  late?: number;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  return (
    <div className="swapper">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div
          key={id}
          className={className}
          initial={still ? { opacity: 0 } : { opacity: 0, filter: "blur(4px)", ...from }}
          animate={{
            opacity: 1,
            filter: "blur(0px)",
            y: 0,
            scale: 1,
            transition: { duration: still ? 0.1 : 0.26, ease: out, delay: late },
          }}
          exit={{
            opacity: 0,
            ...(still ? {} : { filter: "blur(4px)", y: -8 }),
            transition: { duration: 0.12, ease: out },
          }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
/** Seeds next to each other start out alike, so stir them first. */
function scatter(index: number) {
  const wild = Math.sin(index * 127.1 + 31.7) * 43758.5453;
  const rand = dice(Math.floor((wild - Math.floor(wild)) * 4294967296));
  rand();
  return rand;
}
const poses = [back, side, loaf, curl, flop];
/** Who lies where. Picked once, and never the same as the one before or the one above. */
const cats = tasks.reduce<{ picture: string; flipped: boolean; place: string; turn: string; late: string }[]>(
  (all, task, i) => {
    const rand = scatter(i + 400),
      free = poses.filter(pose => ![all[i - 1], all[i - 5], all[i - 10]].some(other => other?.picture === pose));
    const picture = task.passed ? free[Math.floor(rand(0, free.length))] : up;
    return [
      ...all,
      {
        picture,
        flipped: rand() < 0.5,
        place: `${rand(-9, 9).toFixed(1)}% ${rand(-14, 14).toFixed(1)}%`,
        turn: `${picture === back ? rand(-8, 8).toFixed(1) : 0}deg`,
        late: `${rand(-5, 0).toFixed(2)}s`,
      },
    ];
  },
  [],
);
function Napper({
  cat,
  on,
  label,
  pick,
}: {
  cat: (typeof cats)[number];
  on: boolean;
  label: string;
  pick: () => void;
}) {
  return (
    <button
      type="button"
      className="cat"
      data-awake={cat.picture === up}
      tabIndex={on ? 0 : -1}
      aria-pressed={on}
      aria-label={label}
      onPointerEnter={event => {
        if (event.pointerType === "mouse") pick();
      }}
      onFocus={pick}
      onClick={pick}
      style={{ translate: cat.place, rotate: cat.turn, "--late": cat.late } as React.CSSProperties}
    >
      <span style={{ scale: cat.flipped ? "-1 1" : undefined }}>
        <img src={cat.picture} width="400" height="244" alt="" loading="lazy" decoding="async" />
      </span>
    </button>
  );
}

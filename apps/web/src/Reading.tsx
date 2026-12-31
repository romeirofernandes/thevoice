import { useEffect, useMemo, useRef, useState } from "react";
import { useVoice, type Trace } from "usethevoice";
import { daisy, dice, type View } from "./field.js";
import { Edge, Field } from "./Painted.js";
import sample from "./sample.json";

const kinds: Record<string, { name: string; colour: string }> = {
  item: { name: "Buttons and fields", colour: "#ffc93c" },
  text: { name: "Words on the page", colour: "#ffb8c6" },
  screen: { name: "Other screens", colour: "#ff8f66" },
  knowledge: { name: "Notes about the site", colour: "#9fd4ff" },
  flow: { name: "Tasks it knows", colour: "#d8b4ff" },
};
const each = 100;
interface Flower {
  x: number;
  y: number;
  h: number;
  s: number;
  order: number;
}
interface Pick {
  kind: string;
  labels: string[];
}

/** One request, as a field. Every flower is 100 tokens of the page. The lit ones are what got sent. */
export function Reading() {
  const { state } = useVoice();
  const mine = !!state.trace;
  const trace = state.trace ?? (sample.trace as Trace),
    goal = mine ? state.goal : sample.goal;
  // About four characters to a token. Close enough to compare.
  const whole = useMemo(
    () => (mine ? Math.max(trace.used, Math.round(document.documentElement.outerHTML.length / 4)) : sample.whole),
    [mine, state.goal],
  );
  const totals = Object.entries(
    trace.parts.reduce<Record<string, number>>((all, part) => {
      all[part.kind] = (all[part.kind] ?? 0) + part.tokens;
      return all;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const picks = useMemo(() => {
    const out: Pick[] = [];
    let full = each,
      last = "";
    for (const part of [...trace.parts].sort((a, b) => a.kind.localeCompare(b.kind))) {
      if (full >= each || (part.kind !== last && full > each / 2)) {
        out.push({ kind: part.kind, labels: [] });
        full = 0;
      }
      full += part.tokens;
      last = part.kind;
      if (part.label.length > 2) out.at(-1)!.labels.push(part.label);
    }
    return out.slice(0, 40);
  }, [trace]);
  const section = useRef<HTMLElement>(null),
    scene = useRef<{ redraw(): void }>(undefined),
    tag = useRef<HTMLDivElement>(null);
  const flowers = useRef<{ key: string; list: Flower[] }>({ key: "", list: [] }),
    since = useRef(0),
    held = useRef(-1);
  const [shown, setShown] = useState<Pick>();
  useEffect(() => {
    since.current = 0;
    scene.current?.redraw();
  }, [trace]);
  const count = Math.min(900, Math.round(whole / each));
  const paint = (c: CanvasRenderingContext2D, view: View) => {
    const taken = [...section.current!.querySelectorAll<HTMLElement>(".pitch > *, .bar")],
      key = `${view.width}x${view.height}x${count}`;
    if (flowers.current.key !== key) {
      const rand = dice(977),
        box = section.current!.getBoundingClientRect(),
        list: Flower[] = [],
        narrow = view.width < 700;
      const blocks = taken
        .map(node => node.getBoundingClientRect())
        .map(r => ({
          l: r.left - box.left - 20,
          r: r.right - box.left + 20,
          t: r.top - box.top - 6,
          b: r.bottom - box.top + 40,
        }));
      const open = blocks[blocks.length - 2].b,
        end = blocks[blocks.length - 1].t;
      let gap = Math.sqrt((view.width * view.height) / count) * 0.72;
      for (let tries = 0; list.length < count && tries < 40_000; tries++) {
        if (tries % 4000 === 3999) gap *= 0.86;
        const x = rand(6, view.width - 6),
          y = rand(60, view.height - 40);
        if (
          blocks.some(r => x > r.l && x < r.r && y > r.t && y < r.b) ||
          list.some(f => (f.x - x) ** 2 + ((f.y - y) * 1.3) ** 2 < gap * gap)
        )
          continue;
        // Smaller further up the slope, like everything else in the painting.
        const far = 0.62 + 0.5 * (y / view.height);
        list.push({ x, y, h: rand(12, 24) * far, s: rand(1.05, 1.9) * far * (narrow ? 0.85 : 1), order: rand() });
      }
      // The ones it picks sit in the clearing, where the hero keeps the cat.
      const middle = list
        .filter(
          f =>
            f.y > open + 50 &&
            f.y < end - 8 &&
            f.x > view.width * (narrow ? 0.08 : 0.14) &&
            f.x < view.width * (narrow ? 0.92 : 0.86),
        )
        .sort((a, b) => a.order - b.order);
      const chosen: Flower[] = [];
      for (let room = narrow ? 58 : 104; chosen.length < 40 && room > 12; room *= 0.8)
        for (const f of middle)
          if (chosen.length < 40 && !chosen.includes(f) && chosen.every(o => Math.hypot(o.x - f.x, o.y - f.y) > room))
            chosen.push(f);
      chosen.forEach((f, i) => {
        f.order = -100 + i;
      });
      list.sort((a, b) => a.y - b.y);
      flowers.current = { key, list };
    }
    since.current ||= view.seconds + 0.001;
    let age = view.seconds - since.current;
    if (age < 0) age += 48;
    if (view.still) age = 99;
    let near = -1,
      best = 34 * 34,
      at = { x: 0, y: 0 };
    for (const flower of flowers.current.list) {
      const index = flower.order < 0 ? Math.round(flower.order + 100) : -1,
        pick = index >= 0 && index < picks.length ? picks[index] : undefined;
      const on = pick ? 1 - (1 - Math.max(0, Math.min(1, (age - 0.25 - index * 0.045) / 0.5))) ** 3 : 0;
      const bend = view.lean(flower.x, flower.y) * 0.6;
      if (!on) {
        daisy(c, flower.x, flower.y, flower.h, flower.s, flower.order > 0.8 ? "#ffd969" : "#fffce4", bend);
        continue;
      }
      const colour = kinds[pick!.kind]?.colour ?? "#fff",
        grow = view.width < 700 ? 4.4 : 6.4,
        s = flower.s + (grow - flower.s) * on,
        h = flower.h + ((view.width < 700 ? 34 : 52) - flower.h) * on;
      c.save();
      c.globalAlpha = 0.3 * on;
      c.fillStyle = "#163e20";
      c.beginPath();
      c.ellipse(flower.x + 3, flower.y + 1, s * 2.6, s * 0.8, 0, 0, 7);
      c.fill();
      c.restore();
      const { u, v } = daisy(c, flower.x, flower.y, h, s, colour, bend);
      const d = (u - view.pointer.x) ** 2 + (v - view.pointer.y) ** 2;
      if (d < best) {
        best = d;
        near = index;
        at = { x: u, y: v - 18 };
      }
    }
    // The tag follows the flower without asking React each frame.
    if (tag.current && near >= 0) {
      const half = tag.current.offsetWidth / 2 + 8;
      tag.current.style.translate = `${Math.max(half, Math.min(view.width - half, at.x))}px ${at.y}px`;
    }
    if (near !== held.current) {
      held.current = near;
      setShown(old => (near >= 0 ? picks[near] : old));
      tag.current?.toggleAttribute("data-on", near >= 0);
    }
  };
  return (
    <section className="painting how" aria-labelledby="how-title" ref={section}>
      <Field paint={paint} handle={scene} />
      <Edge side="top" />
      <Edge side="bottom" flip />
      <div className="pitch">
        <h2 id="how-title">It reads less than you’d&nbsp;think.</h2>
        <p>
          Every daisy here is {each} tokens of one web page. Sending them all is slow, costs more, and the AI gets lost
          in it. So it scores them against what you asked and picks the few that matter.
        </p>
      </div>
      <figure className="bar" data-usethevoice="">
        <figcaption>
          {mine ? "Your last request" : "A real request, in a CRM"}
          <span>{goal}</span>
        </figcaption>
        <p className="count">
          <strong>{trace.used.toLocaleString("en")}</strong> tokens sent, out of about{" "}
          {(Math.round(whole / 100) * 100).toLocaleString("en")} on the page
        </p>
        <ul>
          {totals.map(([kind, tokens]) => (
            <li key={kind}>
              <Bloom colour={kinds[kind]?.colour ?? "#fff"} />
              <span>{kinds[kind]?.name ?? kind}</span>
              <span className="number">{tokens.toLocaleString("en")}</span>
            </li>
          ))}
        </ul>
      </figure>
      <div className="tag" ref={tag} aria-hidden="true">
        <div>
          <strong>{kinds[shown?.kind ?? ""]?.name}</strong>
          {shown?.labels.slice(0, 3).map((label, i) => (
            <span key={i}>{label.length > 44 ? `${label.slice(0, 42).trimEnd()}…` : label}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
const Bloom = ({ colour }: { colour: string }) => (
  <svg viewBox="-12 -12 24 24" width="20" height="20" aria-hidden="true">
    {[0, 72, 144, 216, 288].map(a => (
      <ellipse key={a} cx="6.4" rx="5.4" ry="3.9" fill={colour} transform={`rotate(${a + 18})`} />
    ))}
    <circle r="3.6" fill="#a8740f" />
  </svg>
);

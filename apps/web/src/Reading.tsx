import { useEffect, useMemo, useRef, useState } from "react";
import { useVoice, type Trace } from "usethevoice";
import { daisy, dice, type View } from "./field.js";
import { Field } from "./Painted.js";
import sample from "./sample.json";

const kinds: Record<string, { name: string; colour: string }> = {
  item: { name: "Buttons and fields", colour: "#ffd34e" }, text: { name: "Words on the page", colour: "#fff3d0" }, screen: { name: "Other screens", colour: "#ff9d76" },
  knowledge: { name: "Notes about the site", colour: "#a9d6ff" }, flow: { name: "Tasks it knows", colour: "#d8b4ff" },
};
const each = 100;
interface Flower { x: number; y: number; h: number; s: number; order: number }
interface Pick { kind: string; labels: string[] }

/** One request, as a field. Every flower is 100 tokens of the page. The lit ones are what got sent. */
export function Reading() {
  const { state } = useVoice();
  const mine = !!state.trace;
  const trace = state.trace ?? sample.trace as Trace, goal = mine ? state.goal : sample.goal;
  // About four characters to a token. Close enough to compare.
  const whole = useMemo(() => mine ? Math.max(trace.used, Math.round(document.documentElement.outerHTML.length / 4)) : sample.whole, [mine, state.goal]);
  const totals = Object.entries(trace.parts.reduce<Record<string, number>>((all, part) => { all[part.kind] = (all[part.kind] ?? 0) + part.tokens; return all; }, {})).sort((a, b) => b[1] - a[1]);
  const picks = useMemo(() => {
    const out: Pick[] = [];
    let full = each, last = "";
    for (const part of [...trace.parts].sort((a, b) => a.kind.localeCompare(b.kind))) {
      if (full >= each || part.kind !== last && full > each / 2) { out.push({ kind: part.kind, labels: [] }); full = 0; }
      full += part.tokens; last = part.kind;
      if (part.label.length > 2) out.at(-1)!.labels.push(part.label);
    }
    return out.slice(0, 40);
  }, [trace]);
  const section = useRef<HTMLElement>(null), scene = useRef<{ redraw(): void }>(undefined), tag = useRef<HTMLDivElement>(null);
  const flowers = useRef<{ key: string; list: Flower[] }>({ key: "", list: [] }), since = useRef(0), held = useRef(-1);
  const [shown, setShown] = useState<Pick>();
  useEffect(() => { since.current = 0; scene.current?.redraw(); }, [trace]);
  const count = Math.min(900, Math.round(whole / each));
  const paint = (c: CanvasRenderingContext2D, view: View) => {
    const words = section.current!.querySelector<HTMLElement>(".words")!, key = `${view.width}x${view.height}x${count}x${words.offsetHeight}`;
    if (flowers.current.key !== key) {
      const rand = dice(977), box = section.current!.getBoundingClientRect(), list: Flower[] = [];
      const taken = [...section.current!.querySelectorAll<HTMLElement>(".words, .tally")].map(node => node.getBoundingClientRect()).map(r => ({ l: r.left - box.left - 24, r: r.right - box.left + 24, t: r.top - box.top + view.lip - 6, b: r.bottom - box.top + view.lip + 46 }));
      const top = view.lip + 50, narrow = view.width < 700;
      let gap = Math.sqrt((view.width * (view.height - top)) / count) * 0.8;
      for (let tries = 0; list.length < count && tries < 40_000; tries++) {
        if (tries % 4000 === 3999) gap *= 0.86;
        const x = rand(10, view.width - 10), y = rand(top, view.height - 12);
        if (taken.some(r => x > r.l && x < r.r && y > r.t && y < r.b) || list.some(f => (f.x - x) ** 2 + ((f.y - y) * 1.25) ** 2 < gap * gap)) continue;
        list.push({ x, y, h: rand(16, 34) * (narrow ? 0.7 : 1), s: rand(1.5, 2.3) * (narrow ? 0.72 : 1), order: rand() });
      }
      // The ones it picks are spread out, but near the middle of the open grass.
      const open = list.filter(f => f.x > view.width * 0.06 && f.x < view.width * 0.94 && f.y > top + 40 && f.y < view.height - 60);
      open.sort((a, b) => a.order - b.order).slice(0, 40).forEach((f, i) => { f.order = -100 + i; });
      list.sort((a, b) => a.y - b.y);
      flowers.current = { key, list };
    }
    since.current ||= view.seconds + 0.001;
    let age = view.seconds - since.current; if (age < 0) age += 48;
    if (view.still) age = 99;
    let near = -1, best = 34 * 34, at = { x: 0, y: 0 };
    for (const flower of flowers.current.list) {
      const index = flower.order < 0 ? Math.round(flower.order + 100) : -1, pick = index >= 0 && index < picks.length ? picks[index] : undefined;
      const on = pick ? 1 - (1 - Math.max(0, Math.min(1, (age - 0.25 - index * 0.045) / 0.5))) ** 3 : 0;
      const bend = view.lean(flower.x, flower.y) * 0.6;
      if (!on) { daisy(c, flower.x, flower.y, flower.h, flower.s, "#a98fa6", bend, "#7d5f63", "#3d4a35"); continue; }
      const colour = kinds[pick!.kind]?.colour ?? "#fff", s = flower.s * (1 + 0.95 * on), h = flower.h * (1 + 0.5 * on);
      const u = flower.x + bend * h, v = flower.y - h;
      c.save(); c.globalCompositeOperation = "screen";
      const glow = c.createRadialGradient(u, v, 0, u, v, 46 * on); glow.addColorStop(0, colour + "88"); glow.addColorStop(0.4, colour + "33"); glow.addColorStop(1, colour + "00");
      c.fillStyle = glow; c.fillRect(u - 50, v - 50, 100, 100); c.restore();
      daisy(c, flower.x, flower.y, h, s, colour, bend, "#c8761d", "#6f8f3a");
      const d = (u - view.pointer.x) ** 2 + (v - view.pointer.y) ** 2;
      if (d < best) { best = d; near = index; at = { x: u, y: v - 14 }; }
    }
    // The tag follows the flower without asking React each frame.
    if (tag.current && near >= 0) { const half = tag.current.offsetWidth / 2 + 8; tag.current.style.translate = `${Math.max(half, Math.min(view.width - half, at.x))}px ${at.y}px`; }
    if (near !== held.current) { held.current = near; setShown(old => near >= 0 ? picks[near] : old); tag.current?.toggleAttribute("data-on", near >= 0); }
  };
  return <section className="how" aria-labelledby="how-title" ref={section}>
    <Field light={["#ffbd73", "#a4789f"]} shade=".words" paint={paint} handle={scene} />
    <div className="words">
      <h2 id="how-title">It reads less than you'd think</h2>
      <p>Every flower here is {each} tokens of one web page. Sending them all is slow, costs more, and the AI gets lost in it.</p>
      <p>So it scores everything on the screen against what you asked and only picks the few that matter. Then it does one thing, looks again, and picks again.</p>
    </div>
    <figure className="tally" data-usethevoice="">
      <figcaption>{mine ? "Your last request" : "A real one, from a CRM's contacts page"}</figcaption>
      <blockquote>{goal}</blockquote>
      <p className="count"><strong>{trace.used.toLocaleString("en")}</strong> <span>of about {(Math.round(whole / 100) * 100).toLocaleString("en")} tokens picked</span></p>
      <ul>{totals.map(([kind, tokens]) => <li key={kind}><Bloom colour={kinds[kind]?.colour ?? "#fff"} /><span>{kinds[kind]?.name ?? kind}</span><span className="number">{tokens.toLocaleString("en")}</span></li>)}</ul>
    </figure>
    <div className="tag" ref={tag} aria-hidden="true"><div><strong>{kinds[shown?.kind ?? ""]?.name}</strong>{shown?.labels.slice(0, 3).map((label, i) => <span key={i}>{label.length > 44 ? `${label.slice(0, 42).trimEnd()}…` : label}</span>)}</div></div>
  </section>;
}
const Bloom = ({ colour }: { colour: string }) => <svg viewBox="-12 -12 24 24" width="20" height="20" aria-hidden="true">{[0, 60, 120, 180, 240, 300].map(a => <ellipse key={a} cx="6.4" rx="5" ry="3.3" fill={colour} stroke="#163e2055" strokeWidth="0.6" transform={`rotate(${a})`} />)}<circle r="3.2" fill="#c8761d" /></svg>;

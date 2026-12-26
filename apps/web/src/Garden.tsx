import { Fragment, useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Painted } from "./Painted.js";
import { plant, soil, wood, type Plant } from "./props.js";

interface Seed { id: string; name: string; note: string; flower: Plant; files: [string, string][] }
const key: [string, string] = [".env.local", "Your key. It never leaves your server."], notes: [string, string] = ["voice.notes.md", "You write what your site is, in plain words."], map: [string, string] = ["voice.map.json", "Your screens and buttons, listed on your machine."];
const vite: [string, string][] = [["vite.config.ts", "One line. Adds the button and a local API."], notes, map, key];
const seeds: Seed[] = [
  { id: "react", name: "React", note: "on Vite", flower: "cornflower", files: vite },
  { id: "next", name: "Next.js", note: "App Router", flower: "daisy", files: [["app/layout.tsx", "One line, before the body closes."], ["app/voice-layer.tsx", "The button."], ["app/api/voice/[step]/route.ts", "Talks to the AI, so your key stays hidden."], notes, map, key] },
  { id: "vue", name: "Vue", note: "on Vite", flower: "tulip", files: vite },
  { id: "svelte", name: "Svelte", note: "on Vite", flower: "poppy", files: vite },
  { id: "sveltekit", name: "SvelteKit", note: "with Vite", flower: "marigold", files: [["src/hooks.client.ts", "The button."], ["vite.config.ts", "One line, for the local API."], ["src/routes/api/voice/[step]/+server.ts", "Talks to the AI, so your key stays hidden."], notes, map, key] },
  { id: "nuxt", name: "Nuxt", note: "version 4", flower: "lavender", files: [["app/plugins/voice.client.ts", "The button."], ["server/api/voice/[step].post.ts", "Talks to the AI, so your key stays hidden."], notes, map, [".env", "Your key. It never leaves your server."]] },
  { id: "other", name: "Others", note: "by hand", flower: "puff", files: [["your page", "Call mountVoice() once, in the browser."], ["your server", "One POST route, with one line in it."], notes, map] },
];
/** Where to stand when you run it. */
export function Folders() {
  return <figure className="folders"><Painted bleed={10} paint={useCallback((c: CanvasRenderingContext2D, w: number, h: number) => {
    c.save(); c.translate(w / 2 - 17, h - 120); wood(c, 34, 120, { seed: 6, upright: true }); c.restore();
    const n = 5, each = 50;
    for (let i = 0; i < n; i++) { c.save(); c.translate(i % 2 ? 4 : 0, i * each + 8); wood(c, w - 4, each + 4, { seed: i + 51 }); c.restore(); }
  }, [])} />
    <figcaption className="quiet">Run it in the web folder, next to package.json, not in the backend</figcaption>
    <ul><li>my-project</li><li>backend</li><li className="here">web <strong>run it here</strong></li><li>package.json</li><li>src</li></ul>
  </figure>;
}
/** Pick a seed packet, see what comes up in your project. */
export function Garden() {
  const [picked, setPicked] = useState(0);
  const seed = seeds[picked], row = useRef<HTMLDivElement>(null);
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (picked + step + seeds.length) % seeds.length;
    setPicked(next); (row.current!.children[next] as HTMLElement).focus();
  };
  return <div className="garden" data-usethevoice="">
    <div className="packets" role="radiogroup" aria-label="Your framework" ref={row} onKeyDown={keys}>{seeds.map((item, i) => <button type="button" key={item.id} role="radio" aria-checked={i === picked} tabIndex={i === picked ? 0 : -1} className="packet" onClick={() => setPicked(i)}>
      <Packet flower={item.flower} seed={i + 2} /><span className="packet-name">{item.name}</span><span className="packet-note">{item.note}</span>
    </button>)}</div>
    <div className="bed">
      <Painted bleed={14} paint={useCallback((c, w, h) => soil(c, w, h), [])} />
      <h3 className="quiet">What it adds to a {seed.name} project</h3>
      <ul key={seed.id} data-count={seed.files.length}>{seed.files.map(([file, what], i) => <li key={file}>
        <Sprout flower={seed.flower} seed={i + picked * 7 + 3} delay={i * 70} />
        <div className="stake"><Painted bleed={4} paint={stakes[i % stakes.length]} /><code>{file.split("/").map((part, j, all) => <Fragment key={j}>{part}{j < all.length - 1 && <>/<wbr /></>}</Fragment>)}</code></div>
        <p>{what}</p>
      </li>)}</ul>
    </div>
  </div>;
}
const stakes = [2, 5, 8].map(seed => (c: CanvasRenderingContext2D, w: number, h: number) => wood(c, w, h, { tone: "pale", seed }));

function Packet({ flower, seed }: { flower: Plant; seed: number }) {
  return <Painted className="art" paint={useCallback((c: CanvasRenderingContext2D, w: number, h: number) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    const tone: Record<Plant, [string, string]> = { cornflower: ["#f7e7b8", "#f1c97a"], daisy: ["#2f6f63", "#7fb069"], poppy: ["#f6e3bd", "#e9b77a"], tulip: ["#cfe3c4", "#8fbf83"], marigold: ["#4a7f86", "#a7c98c"], lavender: ["#fbe6c0", "#e7b9a0"], puff: ["#5b7fa8", "#a9c5b0"] };
    tone[flower].forEach((colour, i) => sky.addColorStop(i, colour));
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.fillStyle = "#3f7d37"; c.beginPath(); c.moveTo(0, h * 0.82); c.quadraticCurveTo(w * 0.4, h * 0.72, w, h * 0.84); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    plant(c, flower, w * 0.24, h * 0.94, h * 0.5, 0.92, -0.3, seed + 20);
    plant(c, flower, w * 0.77, h * 0.95, h * 0.54, 0.95, 0.35, seed + 9);
    plant(c, flower, w * 0.5, h * 1.0, h * 0.72, 1, 0.08, seed);
  }, [flower, seed])} />;
}
/** Grows once when it appears, then moves with the breeze. */
function Sprout({ flower, seed, delay }: { flower: Plant; seed: number; delay: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, c = canvas.getContext("2d")!, still = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, born = 0, seen = false, last = 0;
    const draw = (now: number) => {
      const w = canvas.offsetWidth, h = canvas.offsetHeight, scale = Math.min(2, devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
      c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, w, h);
      const age = still.matches ? 1 : Math.max(0, Math.min(1, (now - born - delay) / 620)), grown = 1 - (1 - age) ** 4;
      plant(c, flower, w / 2, h - 2, h * (0.66 + ((seed * 37) % 10) / 90), grown, still.matches ? 0.1 : 0.12 + 0.3 * Math.sin(now / 900 + seed) * grown, seed);
    };
    const tick = (now: number) => { frame = 0; if (!seen) return; if (now - last > 30) { draw(now); last = now; } if (!still.matches) frame = requestAnimationFrame(tick); };
    const view = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) { born ||= performance.now(); if (!frame) frame = requestAnimationFrame(tick); } });
    view.observe(canvas);
    return () => { cancelAnimationFrame(frame); view.disconnect(); };
  }, [flower, seed, delay]);
  return <canvas ref={ref} className="sprout" aria-hidden="true" />;
}

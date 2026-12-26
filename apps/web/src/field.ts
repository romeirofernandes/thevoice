import { getTurf, onTurf } from "./meadow.js";

/** A stretch of the hero's meadow behind a section. Its light runs from one colour to the next, so the page is one long day. */
export interface FieldOptions {
  /** Multiplied over the grass, top to bottom. The last colour is the next section's first. */
  light: [string, string];
  /** Elements that sit in the shade of a tree, so words stay readable. */
  shade?: string;
  /** Loose daisies in the grass. */
  daisies?: number;
  /** Draws on top of the grass, in CSS pixels. `lip` is where the ground starts. */
  paint?: (c: CanvasRenderingContext2D, view: View) => void;
}
export interface View { width: number; height: number; lip: number; seconds: number; still: boolean; pointer: { x: number; y: number; force: number }; lean: (x: number, y: number, phase?: number) => number; dirty: boolean }
export const lip = 124;
const { sin, cos, PI, max, min, abs, exp, pow } = Math;
const tau = PI * 2;
export function dice(seed: number) {
  const next = (a = 0, b = 1) => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return a + ((b - a) * seed) / 4294967296; };
  return Object.assign(next, { pick: <T>(items: readonly T[]) => items[Math.floor(next(0, items.length))] });
}
const mix = (from: string, to: string, t: number) => "#" + [1, 3, 5].map(i => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - t) + parseInt(to.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const layer = (width: number, height: number) => { const canvas = document.createElement("canvas"); canvas.width = max(1, Math.round(width)); canvas.height = max(1, Math.round(height)); return canvas; };

const pointer = { x: -999, y: -999, force: 0 };
let listening = 0;
const move = (event: PointerEvent) => { pointer.x = event.clientX; pointer.y = event.clientY; pointer.force = 1; };

export function mountField(canvas: HTMLCanvasElement, options: FieldOptions) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, last = 0, seconds = 0, seen = false, near = false, gone = false, painted = "";
  let render: ((dirty: boolean) => void) | undefined;
  const section = canvas.parentElement!;

  const build = () => {
    const turf = getTurf(), box = canvas.getBoundingClientRect();
    if (!turf || !box.width || !box.height || gone) return;
    painted = `${Math.round(box.width)}x${Math.round(box.height)}`;
    const W = box.width, H = box.height, scale = min(1.4, devicePixelRatio || 1);
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    const c = canvas.getContext("2d")!;
    const rand = dice(4099 + Math.round(H));
    const edge = (x: number) => lip - 20 + 9 * sin(x * 0.0061 + 1) + 5 * sin(x * 0.019);
    const outline = () => { const path = new Path2D(); path.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) path.lineTo(x, edge(x)); path.lineTo(W, H); path.closePath(); return path; };

    // The ground, laid like overlapping strips of the same painting.
    const ground = layer(canvas.width, canvas.height), g = ground.getContext("2d")!;
    g.scale(scale, scale);
    const size = max(W / turf.W, 0.86), strip = turf.H * size, width = turf.W * size, overlap = 220;
    for (let y = lip - 40, i = 0; y < H; y += strip - overlap, i++) {
      const piece = layer(W, strip), p = piece.getContext("2d")!;
      p.save();
      if (i % 2 === 0) { p.translate(W, 0); p.scale(-1, 1); }
      p.drawImage(turf.canvas, (W - width) / 2, 0, width, strip);
      p.restore();
      if (i) { p.globalCompositeOperation = "destination-in"; const fade = p.createLinearGradient(0, 0, 0, overlap); fade.addColorStop(0, "#0000"); fade.addColorStop(1, "#000"); p.fillStyle = fade; p.fillRect(0, 0, W, strip); }
      g.drawImage(piece, 0, y, W, strip);
    }
    g.globalCompositeOperation = "multiply";
    const light = g.createLinearGradient(0, lip, 0, H);
    light.addColorStop(0, options.light[0]); light.addColorStop(1, options.light[1]);
    g.fillStyle = light; g.fillRect(0, 0, W, H);
    // Broad soft shadows, the way clouds cross the hero.
    for (let i = 0; i < 5; i++) { const x = rand(0, W), y = rand(lip, H), r = rand(180, 420); const cloud = g.createRadialGradient(x, y, r * 0.2, x, y, r); cloud.addColorStop(0, "#7fa39a66"); cloud.addColorStop(1, "#ffffff00"); g.fillStyle = cloud; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.globalCompositeOperation = "source-over";
    const quiet: { l: number; r: number; t: number; b: number }[] = [], covered = (x: number, y: number) => quiet.some(q => x > q.l && x < q.r && y > q.t && y < q.b);
    if (options.shade) for (const element of section.querySelectorAll<HTMLElement>(options.shade)) {
      // A tree somewhere off to the side: soft in the middle, leafy at the edge.
      const spot = element.getBoundingClientRect(), x = spot.left - box.left + spot.width / 2, y = spot.top - box.top + spot.height / 2, rx = spot.width / 2 + 210, ry = spot.height / 2 + 150;
      quiet.push({ l: spot.left - box.left - 12, r: spot.right - box.left + 12, t: spot.top - box.top - 8, b: spot.bottom - box.top + 30 });
      g.save(); g.translate(x, y); g.save(); g.scale(rx / 300, ry / 300);
      const tree = g.createRadialGradient(0, 0, 60, 0, 0, 300);
      tree.addColorStop(0, "#07281ed0"); tree.addColorStop(0.5, "#082b20b4"); tree.addColorStop(0.78, "#0a322557"); tree.addColorStop(1, "#0c372700");
      g.fillStyle = tree; g.fillRect(-300, -300, 600, 600); g.restore();
      for (let i = 0; i < 620; i++) {
        const a = rand(0, tau), d = 0.62 + 0.4 * pow(rand(), 0.8), wave = 1 + 0.09 * sin(a * 5 + 1) + 0.06 * sin(a * 11), light = d > 0.7 && rand() < 0.2;
        g.globalAlpha = light ? rand(0.03, 0.09) : rand(0.1, 0.34) * (1.25 - d);
        g.fillStyle = light ? "#d9f08a" : "#062619";
        g.beginPath(); g.ellipse(rx * d * wave * cos(a), ry * d * wave * sin(a), rand(4, light ? 11 : 24), rand(2.5, light ? 6 : 11), rand(-0.7, 0.4), 0, tau); g.fill();
      }
      g.restore(); g.globalAlpha = 1;
    }
    g.globalCompositeOperation = "destination-in"; g.fillStyle = "#000"; g.fill(outline());

    // Loose tufts, coloured for the light at their height.
    const levels = 5;
    const sprites = Array.from({ length: levels }, (_, level) => turf.sprites.map(sprite => {
      const copy = layer(sprite.width, sprite.height), s = copy.getContext("2d")!;
      // Built up until its soft edges are solid, or the light would leave a pale halo.
      for (let i = 0; i < 8; i++) s.drawImage(sprite, 0, 0);
      s.globalCompositeOperation = "multiply"; s.fillStyle = mix(options.light[0], options.light[1], level / (levels - 1)); s.fillRect(0, 0, copy.width, copy.height);
      s.globalCompositeOperation = "destination-in"; s.drawImage(sprite, 0, 0);
      return copy;
    }));
    type Clump = { x: number; y: number; h: number; slant: number; phase: number; sprite: HTMLCanvasElement; alpha: number };
    const clumps: Clump[] = [];
    const add = (x: number, y: number, h: number, shade: number, alpha: number) => { const level = min(levels - 1, max(0, Math.round((y / H) * (levels - 1)))); clumps.push({ x, y, h, slant: rand(-0.56, 0.21), phase: rand(-0.75, 0.75), alpha, sprite: sprites[level][Math.floor(rand(0, 32)) + shade * 32] }); };
    for (let base = lip + 30, row = 0; base < H + 50; base += rand(46, 86), row++) {
      const slope = rand(0.03, 0.15), tall = rand(10, 30);
      for (let x = -24; x < W + 26; x += rand(13, 34)) { const y = base + (x - W / 2) * slope + 5 * sin(x * 0.026 + base); if (y > edge(x) + 6 && !covered(x, y)) add(x, y, tall * rand(0.5, 1.5) * (0.7 + 0.31 * sin(x * 0.028 + row)), rand() < 0.27 ? 1 : 2, 0.72); }
    }
    // The near edge of the hill, which hides where the last section ends.
    for (let x = -40; x < W + 40; x += rand(3.5, 9)) add(x, edge(x) + rand(4, 26), rand(34, 78) * (1 + 0.3 * cos(x * 0.031)), rand() < 0.1 ? 1 : rand() < 0.35 ? 0 : 2, 0.96);
    clumps.sort((a, b) => a.y - b.y);
    const daisies = Array.from({ length: options.daisies ?? 0 }, () => { const x = rand(0, W); return { x, y: rand(lip + 40, H - 10), h: rand(12, 26), s: rand(0.7, 1.7), colour: rand.pick(["#fffad2", "#fffce4", "#ffd969", "#c7ebff"]) }; });
    const lit = daisies.map(daisy => ({ ...daisy, colour: mix(daisy.colour, mix(options.light[0], options.light[1], daisy.y / H), 0.35) })).filter(daisy => !covered(daisy.x, daisy.y));

    render = dirty => {
      const spot = canvas.getBoundingClientRect(), px = pointer.x - spot.left, py = pointer.y - spot.top, a = (seconds / 12) * tau;
      const lean = (x: number, y: number, phase = 0) => {
        const pulse = pow(0.5 + 0.5 * sin(2 * a - x * 0.0076 - y * 0.004), 4), dx = x - px, dy = y - py;
        const touch = pointer.force > 0.003 && abs(dx) < 170 && abs(dy) < 170 ? (exp(-(dx * dx + dy * dy) / 8000) * pointer.force * dx) / 26 : 0;
        return 0.25 + 0.3 * sin(3 * a - 0.0125 * x + 0.0084 * y + phase * 0.4) + 0.49 * pulse + 0.085 * sin(a * 6 - x * 0.021 + phase) + touch;
      };
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(ground, 0, 0);
      // Only what's on screen gets blown about.
      const top = -spot.top - 120, bottom = innerHeight - spot.top + 120;
      for (const b of clumps) {
        if (b.y < top || b.y > bottom) continue;
        const bend = lean(b.x, b.y, b.phase) + b.slant, h = b.h / (1 + 0.23 * bend * bend);
        c.globalAlpha = b.alpha;
        c.setTransform(scale, 0, -bend * scale, scale, b.x * scale, b.y * scale);
        c.drawImage(b.sprite, -b.h * 0.59, -h * 1.27, b.h * 1.18, h * 1.44);
      }
      c.globalAlpha = 1;
      c.setTransform(scale, 0, 0, scale, 0, 0);
      for (const d of lit) if (d.y > top && d.y < bottom) daisy(c, d.x, d.y, d.h, d.s, d.colour, lean(d.x, d.y) * 0.6);
      options.paint?.(c, { width: W, height: H, lip, seconds, still: reduced.matches, pointer: { x: px, y: py, force: pointer.force }, lean, dirty });
    };
    render(true);
  };
  const drop = () => { render = undefined; painted = ""; canvas.width = canvas.height = 1; };
  const tick = (now: number) => {
    if (gone || !seen || document.hidden || reduced.matches) { frame = 0; return; }
    frame = requestAnimationFrame(tick);
    if (now - last < 31) return;
    const dt = min(0.1, (now - last) / 1000);
    last = now; seconds = (seconds + dt) % 48; pointer.force *= exp(-dt * 2.65);
    render?.(false);
  };
  const start = () => { if (!frame && seen && !reduced.matches) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const refresh = () => { if (near) { build(); start(); } };
  // Painted when it's about a screen away, let go when it's far behind.
  const approach = new IntersectionObserver(([entry]) => { near = entry.isIntersecting; if (near && !render) refresh(); else if (!near) drop(); }, { rootMargin: "130% 0px" });
  const view = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; start(); });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const resize = new ResizeObserver(() => { const box = canvas.getBoundingClientRect(); if (!render || painted === `${Math.round(box.width)}x${Math.round(box.height)}`) return; clearTimeout(timer); timer = setTimeout(refresh, 90); });
  approach.observe(canvas); view.observe(canvas); resize.observe(canvas);
  const off = onTurf(() => { clearTimeout(timer); timer = setTimeout(refresh, 60); });
  document.addEventListener("visibilitychange", start); reduced.addEventListener("change", start);
  if (!listening++) addEventListener("pointermove", move, { passive: true });
  void document.fonts.ready.then(refresh);
  return {
    /** Draw once now. Needed when motion is off and something on it changed. */
    redraw() { if (!frame) render?.(true); },
    destroy() { gone = true; cancelAnimationFrame(frame); clearTimeout(timer); approach.disconnect(); view.disconnect(); resize.disconnect(); off(); document.removeEventListener("visibilitychange", start); reduced.removeEventListener("change", start); if (!--listening) removeEventListener("pointermove", move); },
  };
}

export function daisy(c: CanvasRenderingContext2D, x: number, y: number, h: number, s: number, colour: string, bend: number, centre = "#edb82f", stem = "#4f7a2a") {
  const u = x + bend * h, v = y - h / (1 + 0.18 * bend * bend);
  c.strokeStyle = stem; c.lineWidth = max(1, s * 0.8); c.lineCap = "round";
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, y - h * 0.47, u, v); c.stroke();
  c.fillStyle = colour;
  for (let i = 0; i < 6; i++) { const a = (tau * i) / 6 + 0.31; c.beginPath(); c.ellipse(u + s * 2.1 * cos(a), v + s * 1.6 * sin(a), s * 1.75, s, a, 0, tau); c.fill(); }
  c.fillStyle = centre; c.beginPath(); c.ellipse(u, v, s * 1.25, s, 0, 0, tau); c.fill();
  return { u, v };
}

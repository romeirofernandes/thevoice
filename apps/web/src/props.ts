import { dice } from "./field.js";

// Everything that stands in the grass, painted with the same kind of brush marks as the grass.
type C = CanvasRenderingContext2D;
type Dice = ReturnType<typeof dice>;
const { sin, cos, PI, max, min, abs, pow } = Math;
const tau = PI * 2;
const ellipse = (c: C, x: number, y: number, w: number, h: number, colour: string, angle = 0) => { c.fillStyle = colour; c.beginPath(); c.ellipse(x, y, max(0, w), max(0, h), angle, 0, tau); c.fill(); };
const line = (c: C, points: [number, number][], colour: string, width: number) => { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };

const woods = {
  dark: { base: ["#94603a", "#7a4b2b", "#5d3720"], marks: ["#b47c4c", "#4b2a17", "#8c5a35", "#6a4025", "#c08a58"], top: "#d19b67", end: "#371d10" },
  pale: { base: ["#ecd5a6", "#dfc08a", "#c79f67"], marks: ["#f6e6c2", "#b88c55", "#e6cb98", "#cfa870", "#fbf0d4"], top: "#fff3d6", end: "#805a33" },
};
/** A board with grain, worn edges and nails. `point` is how far the arrow end sticks out. */
export function wood(c: C, w: number, h: number, { seed = 1, tone = "dark", point = 0, upright = false, stake = 0, nails = [] }: { seed?: number; tone?: keyof typeof woods; point?: number; upright?: boolean; stake?: number; nails?: [number, number][] } = {}) {
  const rand = dice(seed * 7919), paint = woods[tone], pad = 4;
  c.lineCap = "round"; c.lineJoin = "round";
  const shape = new Path2D(), corners: [number, number][] = [[pad, pad], [w - pad - point, pad], ...(point ? [[w - pad, h / 2] as [number, number]] : []), [w - pad - point, h - pad - stake], ...(stake ? [[w * 0.56, h - pad], [w * 0.44, h - pad]] as [number, number][] : []), [pad, h - pad - stake]];
  corners.forEach(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % corners.length], steps = max(2, Math.round((abs(nx - x) + abs(ny - y)) / 16));
    for (let j = 0; j < steps; j++) { const t = j / steps, dx = x + (nx - x) * t + rand(-1.5, 1.5), dy = y + (ny - y) * t + rand(-1.5, 1.5); if (!i && !j) shape.moveTo(dx, dy); else shape.lineTo(dx, dy); }
  });
  shape.closePath();
  const base = upright ? c.createLinearGradient(0, 0, w, 0) : c.createLinearGradient(0, 0, 0, h);
  paint.base.forEach((colour, i) => base.addColorStop(i / 2, colour));
  c.fillStyle = base; c.fill(shape);
  c.save(); c.clip(shape);
  const long = upright ? h : w, across = upright ? w : h, knots = Array.from({ length: Math.round(long / 190) + (seed % 2) }, () => ({ at: rand(long * 0.12, long * 0.88), off: rand(across * 0.25, across * 0.75), r: rand(3, 6) }));
  for (let i = 0; i < long * across / 60; i++) {
    const from = rand(-20, long), length = rand(14, 120), off = rand(0, across), points: [number, number][] = [];
    for (let s = 0; s <= 6; s++) {
      const at = from + (length * s) / 6;
      let y = off + 1.6 * sin(at * 0.03 + off * 0.4);
      for (const knot of knots) { const d = at - knot.at, side = off < knot.off ? -1 : 1; y += side * knot.r * 1.5 * Math.exp(-(d * d) / 260) * Math.exp(-abs(off - knot.off) / 12); }
      points.push(upright ? [y, at] : [at, y]);
    }
    c.globalAlpha = rand(0.1, 0.5);
    line(c, points, rand.pick(paint.marks), rand(0.5, 2.2));
  }
  c.globalAlpha = 0.85;
  for (const knot of knots) { const [x, y] = upright ? [knot.off, knot.at] : [knot.at, knot.off]; ellipse(c, x, y, knot.r * (upright ? 0.8 : 1.5), knot.r * (upright ? 1.5 : 0.8), paint.marks[1]); ellipse(c, x, y, knot.r * 0.6, knot.r * 0.4, paint.end); }
  c.globalAlpha = 1;
  // Sun along the top edge, damp along the bottom.
  c.strokeStyle = paint.end; c.lineWidth = 5; c.globalAlpha = 0.5; c.save(); c.translate(0, -2); c.stroke(shape); c.restore();
  c.strokeStyle = paint.top; c.lineWidth = 3; c.globalAlpha = 0.85; c.save(); c.translate(1, 2.4); c.clip(new Path2D(`M0 0H${w}V${h * 0.45}H0Z`)); c.stroke(shape); c.restore();
  c.restore(); c.globalAlpha = 1;
  for (const [x, y] of nails) { ellipse(c, x + 0.8, y + 1.4, 3.9, 3.9, "#2a160c88"); ellipse(c, x, y, 3.3, 3.3, "#5b5f5c"); ellipse(c, x - 0.9, y - 1, 1.3, 1.1, "#c9d0c6"); }
}

export type Plant = "cornflower" | "daisy" | "poppy" | "tulip" | "marigold" | "lavender" | "puff";
const petals = (c: C, r: Dice, count: number, length: number, width: number, colours: string[], squash = 0.8, from = 0) => { for (let i = 0; i < count; i++) { const a = (tau * i) / count + r(-0.09, 0.09) + from, l = length * r(0.86, 1.1); c.save(); c.scale(1, squash); c.rotate(a); ellipse(c, l * 0.56, 0, l * 0.52, width * r(0.85, 1.1), r.pick(colours)); c.globalAlpha *= 0.4; line(c, [[l * 0.2, 0], [l * 0.88, 0]], colours[0], 1); c.globalAlpha /= 0.4; c.restore(); } };
/** One plant from the ground up. `grown` runs from a bare patch at 0 to full bloom at 1. */
export function plant(c: C, kind: Plant, x: number, y: number, height: number, grown: number, bend = 0, seed = 1) {
  if (grown <= 0.01) return;
  const r = dice(seed * 104729 + 17), stem = height * min(1, grown * 1.25), tipX = x + bend * stem * 0.26, tipY = y - stem, open = max(0, min(1, (grown - 0.45) / 0.55)), s = height / 120;
  c.save(); c.lineCap = "round"; c.lineJoin = "round";
  const stalk = (dx: number, dy: number, w: number, colour: string) => { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * 0.12, y + dy * 0.55, x + dx, y + dy); c.stroke(); };
  const leaf = (at: number, side: number, l: number) => { c.save(); c.translate(x + (tipX - x) * at * at, y - stem * at); c.rotate(side < 0 ? PI + 0.62 : -0.62); const g = c.createLinearGradient(0, 0, l, 0); g.addColorStop(0, "#2e6a2b"); g.addColorStop(1, "#8cc152"); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -l * 0.34, l, 0); c.quadraticCurveTo(l * 0.5, l * 0.2, 0, 0); c.fill(); line(c, [[2, 0], [l * 0.85, -1]], "#d3ec9480", 1); c.restore(); };
  if (kind === "lavender") {
    for (let j = -2; j <= 2; j++) { const dx = (tipX - x) + j * 13 * s * grown, dy = -stem * (1 - abs(j) * 0.09); stalk(dx, dy, 2.2 * s, "#4c7f39"); for (let k = 0; k < 9 * open; k++) { const t = 1 - k * 0.052; for (const side of [-1, 1]) ellipse(c, x + dx * t * t + side * 3.4 * s, y + dy * t, 4.2 * s, 3 * s, r.pick(["#7a63c7", "#9a86df", "#6450ad", "#b9a9ee"]), side * 0.6); } }
    c.restore(); return;
  }
  stalk(tipX - x, -stem, 4.2 * s, "#2f6a2c"); stalk(tipX - x - 0.8, -stem, 1.7 * s, "#86ba4c");
  leaf(0.28, -1, 34 * s * min(1, grown * 1.6)); leaf(0.42, 1, 30 * s * min(1, grown * 1.4));
  if (kind === "tulip") leaf(0.08, 1, 58 * s * min(1, grown * 1.4));
  c.translate(tipX, tipY); c.rotate(bend * 0.16);
  if (open < 0.05) { ellipse(c, 0, -3 * s, 4 * s, 7 * s, "#5d963b"); c.restore(); return; }
  c.scale(s * open, s * open);
  if (kind === "cornflower") { petals(c, r, 13, 31, 7, ["#3f63cf", "#5e84ea", "#3152b6", "#7b9cf5"]); petals(c, r, 9, 17, 5, ["#2c439c", "#5a53c4", "#3a57bd"], 0.8, 0.3); for (let i = 0; i < 14; i++) line(c, [[0, 0], [r(-9, 9), r(-11, 5)]], r.pick(["#2a2d75", "#c5b8ff", "#6b5fd0"]), 1.5); }
  else if (kind === "daisy") { petals(c, r, 17, 31, 5, ["#fffdf0", "#f2efdc", "#ffffff", "#e3e6dc"]); ellipse(c, 0, 1, 10, 8.4, "#cf9422"); ellipse(c, -1, -0.6, 8.6, 6.8, "#f3c33b"); for (let i = 0; i < 26; i++) ellipse(c, r(-6, 6), r(-5, 4), 0.9, 0.7, r.pick(["#b67a14", "#ffe28a"])); }
  else if (kind === "marigold") { petals(c, r, 15, 30, 8, ["#e8842a", "#f29d35", "#d96f1d"]); petals(c, r, 12, 22, 7, ["#f7ae3f", "#ee9230", "#fbc45a"], 0.8, 0.2); petals(c, r, 9, 13, 6, ["#ffd069", "#f5aa3a"], 0.8, 0.4); ellipse(c, 0, 0, 5, 4, "#a4550f"); }
  else if (kind === "poppy") { for (const [a, l] of [[-0.5, 27], [3.6, 27], [1.5, 24], [4.7, 26], [2.6, 23]] as const) { c.save(); c.rotate(a); const g = c.createRadialGradient(5, 0, 2, 14, 0, l); g.addColorStop(0, "#8f1c18"); g.addColorStop(0.45, "#df3f2a"); g.addColorStop(1, "#f7704a"); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(6, -23, l + 5, -21, l, -2); c.bezierCurveTo(l + 5, 19, 6, 22, 0, 0); c.fill(); for (let i = 0; i < 6; i++) line(c, [[6, r(-3, 3)], [l * 0.85, r(-13, 13)]], "#ffb09033", 1.2); c.restore(); } ellipse(c, 0, 0, 6.5, 5.6, "#26331f"); for (let i = 0; i < 14; i++) { const a = r(0, tau); ellipse(c, 10 * cos(a), 8 * sin(a), 1.3, 1.3, "#1d1420"); } ellipse(c, -1, -1, 3.2, 2.6, "#87a35b"); }
  else if (kind === "tulip") { const cup = (d: string, colours: [string, string]) => { const g = c.createLinearGradient(0, -44, 0, 6); g.addColorStop(0, colours[0]); g.addColorStop(1, colours[1]); c.fillStyle = g; c.fill(new Path2D(d)); }; cup("M-15 2C-26-14-22-32-11-46C-3-36-2-20 0 0Z", ["#ee7f98", "#b53a5f"]); cup("M15 2C26-14 22-32 11-46C3-36 2-20 0 0Z", ["#f08fa4", "#ab3358"]); cup("M-14 2C-17-18-9-36 0-49C10-36 17-18 14 2Q0 9-14 2Z", ["#ffb3bd", "#d2577a"]); for (let i = 0; i < 12; i++) { const v = r(-10, 10); line(c, [[v, 1], [v * 0.7, r(-36, -18)]], r.pick(["#ffd9dd55", "#a72f5644"]), 1.3); } }
  else { for (let i = 0; i < 64; i++) { const a = r(0, tau), l = r(16, 29); line(c, [[0, 0], [l * cos(a), l * sin(a) * 0.95]], "#f4f2e266", 0.8); ellipse(c, l * cos(a), l * sin(a) * 0.95, 1.9, 1.9, r.pick(["#fffef2dd", "#eef0dfcc"])); } ellipse(c, 0, 0, 4.4, 4, "#8a7a52"); }
  c.restore();
}

/** Dug earth with a ragged grassy rim. */
export function soil(c: C, w: number, h: number, seed = 3) {
  const r = dice(seed * 31337), edge = new Path2D(), rim: [number, number][] = [];
  // A squashed circle with wobbly sides, the way a spade leaves it.
  for (let i = 0; i < 260; i++) {
    const a = (tau * i) / 260, pinch = (v: number) => Math.sign(v) * pow(abs(v), 0.17), wobble = 1 - 0.012 * sin(a * 9 + 1) - 0.01 * sin(a * 23);
    const x = w / 2 + (w / 2 - 16) * pinch(cos(a)) * wobble + r(-2, 2), y = h / 2 + (h / 2 - 20) * pinch(sin(a)) * (1 - 0.035 * sin(a * 7) - 0.02 * sin(a * 31)) + r(-2, 2);
    rim.push([x, y]); if (!i) edge.moveTo(x, y); else edge.lineTo(x, y);
  }
  edge.closePath();
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#4a2d1c"); g.addColorStop(0.35, "#6a4329"); g.addColorStop(1, "#43281a");
  c.fillStyle = g; c.fill(edge); c.save(); c.clip(edge);
  for (let i = 0; i < (w * h) / 42; i++) { c.globalAlpha = r(0.12, 0.62); const s = r(1, 9); ellipse(c, r(0, w), r(0, h), s, s * r(0.3, 0.7), r.pick(["#7e5335", "#3a2114", "#936442", "#5a3822", "#2c180e", "#a87a53"]), r(-0.4, 0.4)); }
  // Furrows.
  for (let y = 40; y < h; y += 46) for (let x = -10; x < w; x += r(6, 17)) { c.globalAlpha = r(0.2, 0.5); ellipse(c, x, y + 5 * sin(x * 0.02) + r(-4, 4), r(8, 24), r(2, 5), r.pick(["#2a170d", "#331d11", "#8a5c3a"])); }
  c.globalAlpha = 0.5; c.strokeStyle = "#1f0f07"; c.lineWidth = 16; c.stroke(edge);
  c.globalAlpha = 1; c.restore();
  // The lawn leans back in over the edge.
  for (let i = 1; i < rim.length; i++) {
    const [x0, y0] = rim[i - 1], [x1, y1] = rim[i], steps = max(1, Math.round((abs(x1 - x0) + abs(y1 - y0)) / 5));
    for (let j = 0; j < steps; j++) {
      const x = x0 + ((x1 - x0) * j) / steps + r(-3, 3), y = y0 + ((y1 - y0) * j) / steps + r(1, 7), l = r(8, 25), lean = r(-0.7, 0.7) * l, wide = r(1.2, 2.6);
      c.fillStyle = r.pick(["#3c6f1f", "#5c8f27", "#86ab36", "#2f5a1d", "#6f9a2c", "#a3bd48"]);
      c.beginPath(); c.moveTo(x - wide, y); c.quadraticCurveTo(x + lean * 0.25 - wide * 0.6, y - l * 0.7, x + lean, y - l); c.quadraticCurveTo(x + lean * 0.4 + wide * 0.5, y - l * 0.65, x + wide, y); c.fill();
    }
  }
}

export interface Coat { base: string; shade: string; light: string; patches?: string[]; stripes?: string }
export const coats: Coat[] = [
  { base: "#ffedd4", shade: "#c9a88c", light: "#fff9ec", patches: ["#72533f", "#4f392f"] },
  { base: "#e39a4b", shade: "#a8622a", light: "#ffc67f", stripes: "#b56a2b" },
  { base: "#8d8a84", shade: "#57555a", light: "#b9b6ae", stripes: "#5f5d60" },
  { base: "#3d3836", shade: "#1f1b1d", light: "#6b625d" },
  { base: "#f4ead8", shade: "#b9a792", light: "#fffaf0" },
  { base: "#fbe6c8", shade: "#bd946f", light: "#fff6e4", patches: ["#d98a3d", "#3f322d"] },
  { base: "#a98360", shade: "#694a33", light: "#d3b08b", stripes: "#5f402b" },
];
/** A cat about 100 by 76. Asleep in a ball, or sitting up and staring at you. */
export function smallCat(c: C, coat: Coat, awake: boolean, seed: number) {
  const r = dice(seed * 6151 + 5), { base, shade, light } = coat;
  c.save(); c.lineCap = "round"; c.lineJoin = "round";
  const fur = (x: number, y: number, w: number, h: number, count: number) => { for (let i = 0; i < count; i++) { const a = r(0, tau), d = pow(r(), 0.5), px = x + w * d * cos(a), py = y + h * d * sin(a), dir = a + PI / 2; c.globalAlpha = r(0.15, 0.5); line(c, [[px, py], [px + r(2, 6) * cos(dir), py + r(2, 6) * sin(dir) * 0.7]], py < y - h * 0.15 ? light : py > y + h * 0.3 ? shade : r.pick([base, light, shade]), r(0.5, 1.4)); } c.globalAlpha = 1; };
  const rim = (x: number, y: number, w: number, h: number, from: number, to: number) => { for (let a = from; a < to; a += 0.09) { const px = x + w * cos(a), py = y + h * sin(a); line(c, [[px, py], [px + r(1, 4) * cos(a + 0.8), py + r(1, 3.5) * sin(a + 0.8)]], sin(a) < 0 ? light : shade, r(0.8, 1.7)); } };
  const ear = (x: number, y: number, dir: number, tilt = 0) => { c.save(); c.translate(x, y); c.rotate(tilt); c.fillStyle = coat.patches?.[0] ?? shade; c.beginPath(); c.moveTo(-6, 4); c.quadraticCurveTo(-4 + dir * 2, -9, dir * 3, -11); c.quadraticCurveTo(7, -4, 7, 4); c.fill(); c.fillStyle = "#e39a80"; c.beginPath(); c.moveTo(-2.5, 3); c.lineTo(dir * 2.4, -6.5); c.lineTo(4, 3); c.fill(); c.restore(); };
  ellipse(c, 51, awake ? 68 : 62, awake ? 27 : 42, awake ? 6 : 10, "#0c2a1c99");
  if (awake) {
    // Tail, haunches, chest, then the face.
    c.strokeStyle = shade; c.lineWidth = 9; c.beginPath(); c.moveTo(68, 64); c.bezierCurveTo(92, 66, 94, 48, 86, 40); c.stroke(); c.strokeStyle = coat.stripes ?? coat.patches?.[0] ?? base; c.lineWidth = 6; c.stroke();
    const body = c.createLinearGradient(30, 30, 72, 70); body.addColorStop(0, light); body.addColorStop(0.45, base); body.addColorStop(1, shade);
    c.fillStyle = body; c.beginPath(); c.moveTo(38, 32); c.bezierCurveTo(26, 48, 24, 68, 36, 70); c.lineTo(66, 70); c.bezierCurveTo(80, 66, 72, 44, 62, 32); c.fill();
    fur(50, 54, 18, 15, 60); if (coat.stripes) for (let i = 0; i < 4; i++) line(c, [[63 + i * 0.8, 42 + i * 6], [71, 45 + i * 6]], coat.stripes, 2.6); if (coat.patches) { ellipse(c, 63, 52, 8, 11, coat.patches[0], 0.3); }
    ellipse(c, 43, 69, 7, 3.6, light); ellipse(c, 56, 69, 7, 3.6, light);
    ear(39, 14, -1, -0.15); ear(61, 14, 1, 0.15);
    const face = c.createRadialGradient(45, 18, 3, 50, 24, 21); face.addColorStop(0, light); face.addColorStop(0.6, base); face.addColorStop(1, shade);
    c.fillStyle = face; c.beginPath(); c.ellipse(50, 24, 18, 15, 0, 0, tau); c.fill(); if (coat.patches) { c.save(); c.beginPath(); c.ellipse(50, 24, 18, 15, 0, 0, tau); c.clip(); ellipse(c, 62, 14, 12, 12, coat.patches[0], 0.4); c.restore(); }
    if (coat.stripes) for (const x of [-5, 0, 5]) line(c, [[50 + x, 10.5], [50 + x * 0.8, 15.5]], coat.stripes, 2);
    fur(50, 25, 16, 12, 34); rim(50, 24, 18, 15, 0, tau);
    for (const x of [42.5, 57.5]) { ellipse(c, x, 23.5, 5.2, 5, "#241a14"); ellipse(c, x, 23.6, 4.4, 4.2, "#f4cf4e"); ellipse(c, x, 23.8, 1.5, 3.5, "#17100c"); ellipse(c, x + 1.3, 22, 1.1, 1.1, "#fff"); }
    ellipse(c, 50, 29.4, 2, 1.4, "#c46a5c"); line(c, [[50, 31], [47.6, 33]], "#4d352a", 1); line(c, [[50, 31], [52.4, 33]], "#4d352a", 1);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) line(c, [[50 + side * 8, 29 + i], [50 + side * 25, 26 + i * 3.4]], "#fffbeaa8", 0.7);
  } else {
    const body = c.createRadialGradient(44, 26, 5, 52, 40, 43); body.addColorStop(0, light); body.addColorStop(0.5, base); body.addColorStop(1, shade);
    const round = new Path2D(); round.ellipse(52, 41, 40, 24.5, -0.05, 0, tau);
    c.fillStyle = body; c.fill(round); c.save(); c.clip(round);
    if (coat.patches) { ellipse(c, 68, 27, 17, 10, coat.patches[0], 0.4); ellipse(c, 44, 20, 9, 5, coat.patches[1], -0.2); }
    if (coat.stripes) for (let i = 0; i < 7; i++) { c.globalAlpha = 0.8; c.strokeStyle = coat.stripes; c.lineWidth = 3.2; c.beginPath(); c.moveTo(38 + i * 8, 15 + abs(i - 2) * 1.4); c.quadraticCurveTo(43 + i * 8, 24, 40 + i * 9, 34 + i); c.stroke(); } c.globalAlpha = 1;
    fur(52, 41, 38, 23, 150); c.restore(); rim(52, 41, 40, 24.5, -0.05, tau);
    // The tail comes all the way round to the nose.
    const tail = (width: number, colour: string) => { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); c.moveTo(89, 46); c.bezierCurveTo(86, 68, 52, 70, 33, 60); c.stroke(); };
    tail(12.5, shade); tail(9, coat.stripes ? base : coat.patches?.[0] ?? base); c.globalAlpha = 0.5; c.save(); c.translate(0, -2); tail(2.6, light); c.restore(); c.globalAlpha = 1;
    if (coat.stripes) for (const [x, y] of [[80, 59], [68, 63], [56, 64], [44, 62]]) line(c, [[x, y - 4], [x + 1, y + 4]], coat.stripes, 3.4);
    ear(15, 35, -1, -0.42); ear(33, 29, 1, 0.12);
    const face = c.createRadialGradient(23, 38, 2, 26, 44, 19); face.addColorStop(0, light); face.addColorStop(0.62, base); face.addColorStop(1, shade);
    c.fillStyle = face; c.beginPath(); c.ellipse(26, 45, 17, 13.6, -0.16, 0, tau); c.fill();
    if (coat.patches) { c.save(); c.beginPath(); c.ellipse(26, 45, 17, 13.6, -0.16, 0, tau); c.clip(); ellipse(c, 15, 37, 9, 9, coat.patches[0]); c.restore(); }
    if (coat.stripes) for (const x of [-4, 0, 4]) line(c, [[25 + x, 32.5], [25 + x, 37]], coat.stripes, 1.9);
    fur(26, 45, 15, 11, 36); rim(26, 45, 17, 13.6, 0, tau);
    c.strokeStyle = coat === coats[3] ? "#d9cdbb" : "#3b2a22"; c.lineWidth = 1.7; for (const x of [19, 32]) { c.beginPath(); c.moveTo(x - 3.6, 43.5 - (x - 19) * 0.12); c.quadraticCurveTo(x, 47.4 - (x - 19) * 0.12, x + 3.6, 43 - (x - 19) * 0.12); c.stroke(); }
    ellipse(c, 25.6, 48.6, 1.9, 1.4, "#c46a5c"); for (const side of [-1, 1]) for (let i = 0; i < 2; i++) line(c, [[25.6 + side * 7, 49 + i * 2], [25.6 + side * 20, 48 + i * 4]], "#fffbea88", 0.7);
  }
  c.restore();
}

/** The print a muddy cat leaves on your paperwork. */
export function paw(c: C, x: number, y: number, s: number, angle: number, colour = "#6b452a") {
  const r = dice(Math.round(x * 13 + y));
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(s, s); c.globalAlpha = 0.34;
  ellipse(c, 0, 5, 8.4, 6.6, colour); ellipse(c, -5, 7, 4.6, 4.4, colour); ellipse(c, 5, 7, 4.6, 4.4, colour);
  for (const [px, py, a] of [[-10, -3, -0.5], [-4, -9.4, -0.16], [4, -9.4, 0.16], [10, -3, 0.5]]) ellipse(c, px, py, 3, 4.2, colour, a);
  for (let i = 0; i < 16; i++) ellipse(c, r(-15, 15), r(-16, 15), r(0.3, 1.1), r(0.3, 1), colour);
  c.restore();
}

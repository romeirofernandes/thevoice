// The hero's cat from the side, asleep on the edge of something. y = 0 is the edge it lies on.
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Point = [number, number];
export const sideStage = { w: 440, h: 256, x: 24, y: 134 };
export interface SideMood { peek: number; awake: number; ear: number; clock: number; look: number }
const { sin, cos, PI, max, min, abs, pow, hypot } = Math, tau = PI * 2;
const cream = "#ffedd4", light = "#fff7e8", shade = "#ddbaa0", deep = "#af8971", brown = "#72533f", dark = "#4f392f";

function random(seed: number) { return (a = 0, b = 1) => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return a + ((b - a) * seed) / 4294967296; }; }
/** A smooth line through the points. */
function curve(points: Point[], closed: boolean, step = 3): Point[] {
  const out: Point[] = [], n = points.length, at = (i: number) => closed ? points[(i + n) % n] : points[max(0, min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], count = max(2, Math.round(hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < count; k++) { const t = k / count, u = t * t, v = u * t; out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v)) as Point); }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}
/** A shape with the broken, tufty edge the hero's cat has. `lie` is how far each tuft leans along the edge. */
function fur(points: Point[], seed: number, size = 4, every = 5, lie = 1.5): Path2D {
  const rand = random(seed), line = curve(points, true), path = new Path2D();
  path.moveTo(...line[0]);
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i];
    // Each tuft rises off the last few points and falls back to the line, so it's a lock of fur and not a thorn.
    if (size && i % every === 0) {
      const [px, py] = line[max(0, i - 3)], long = hypot(x - px, y - py) || 1, tx = (x - px) / long, ty = (y - py) / long, h = size * rand(0.25, 0.95), on = long + h * lie * rand(0.2, 1);
      path.quadraticCurveTo(px + tx * long * 0.5 + ty * h * 0.75, py + ty * long * 0.5 - tx * h * 0.75, px + tx * on + ty * h, py + ty * on - tx * h);
    }
    path.lineTo(x, y);
  }
  path.closePath();
  return path;
}
const smooth = (points: Point[]) => fur(points, 1, 0);

export function sideCat(c: Ctx, seconds: number, mood: SideMood, { hang = true } = {}) {
  const a = (seconds / 12) * tau, breath = pow(0.5 - 0.5 * cos(4 * a), 0.83);
  const fill = (path: Path2D, colour: string) => { c.fillStyle = colour; c.fill(path); };
  const line = (d: string, colour: string, width: number) => { c.strokeStyle = colour; c.lineWidth = width; c.stroke(new Path2D(d)); };
  const dot = (x: number, y: number, w: number, h: number, colour: string, angle = 0) => { c.fillStyle = colour; c.beginPath(); c.ellipse(x, y, w, h, angle, 0, tau); c.fill(); };
  /** Short strokes of fur that follow `flow`. */
  const hairs = (seed: number, count: number, box: [number, number, number, number], flow: (x: number, y: number) => number, colours: string[], long = 9, wide = 1.7) => {
    const rand = random(seed);
    for (let i = 0; i < count; i++) { const x = rand(box[0], box[2]), y = rand(box[1], box[3]), t = flow(x, y) + rand(-0.25, 0.25), l = rand(2, long); c.strokeStyle = colours[Math.floor(rand(0, colours.length))]; c.lineWidth = rand(0.5, wide); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + cos(t) * l * 0.5, y + sin(t) * l * 0.5 - 0.6, x + cos(t) * l, y + sin(t) * l); c.stroke(); }
  };
  c.lineCap = "round"; c.lineJoin = "round";

  // Tail. Ringed like the hero's, over the edge or along the ground.
  const swing = sin(2 * a - 0.6), flick = pow(0.5 + 0.5 * cos(2 * a - 1), 9) * sin(6 * a);
  const spine = curve(hang
    ? [[352, -20], [376, -15], [392, 4], [395 + swing * 1.5, 34], [390 + swing * 4, 64], [377 + swing * 7 + flick * 5, 89], [357 + swing * 8 + flick * 10, 99]]
    : [[346, -16], [376, -9], [400, -7], [414, -14], [420 + swing, -28 - flick * 4], [414 + swing * 2, -41 - flick * 6]], false, 4);
  const tail = (dx: number, dy: number, flat?: string) => {
    const n = spine.length - 1;
    for (let i = 0; i < n; i++) {
      const [x, y] = spine[i], [u, v] = spine[i + 1], t = i / n, w = (21 - 6 * t) * (hang ? 1 : 0.86), ring = i % 8 >= 4 || t > 0.9;
      c.strokeStyle = flat ?? (ring ? "#432b24" : "#7d5a42"); c.lineWidth = w + 1.6; c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(u + dx, v + dy); c.stroke();
    }
    if (flat) return;
    for (let i = 0; i < n; i++) {
      const [x, y] = spine[i], [u, v] = spine[i + 1], t = i / n, w = (21 - 6 * t) * (hang ? 1 : 0.86), ring = i % 8 >= 4 || t > 0.9, nx = (v - y), ny = -(u - x), l = hypot(nx, ny) || 1;
      c.strokeStyle = ring ? "#513326" : "#977052"; c.lineWidth = w - 1; c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke();
      c.strokeStyle = ring ? "#714832" : "#b98f69"; c.lineWidth = w * 0.34; c.beginPath(); c.moveTo(x + nx / l * w * 0.24, y + ny / l * w * 0.24); c.lineTo(u + nx / l * w * 0.24, v + ny / l * w * 0.24); c.stroke();
    }
  };
  const dangle = 0.05 * sin(2 * a + 1) + 0.03 * breath;
  const paw = (flat?: string) => {
    c.save(); c.translate(126, -14); c.rotate(dangle);
    const leg = fur([[-16, -6], [-15, 16], [-13, 34], [-17, 46], [-12, 57], [0, 60], [10, 56], [13, 45], [10, 30], [15, 12], [18, -8]], 31, flat ? 0 : 1.6, 5);
    fill(leg, flat ?? cream);
    if (!flat) {
      c.save(); c.clip(leg);
      fill(smooth([[4, -10], [6, 20], [3, 40], [6, 62], [26, 60], [24, -10]]), shade);
      fill(smooth([[11, -10], [12, 14], [8, 34], [11, 60], [26, 60], [24, -10]]), deep);
      c.restore();
      line("M-7 50 Q-7.5 55 -5.5 58 M1 51 Q1.5 56 1 59.5", "#a57f69", 1.5);
    }
    c.restore();
  };
  if (hang) { c.save(); c.beginPath(); c.rect(-200, 0, 900, 400); c.clip(); c.translate(-7, 8); tail(0, 0, "#9a6d0f"); paw("#9a6d0f"); c.restore(); }
  else { dot(200, 3, 200, 9, "#163e20"); c.save(); c.translate(-3, 5); tail(0, 0, "#163e20"); c.restore(); }
  if (hang) tail(0, 0);

  // Body. The back and ribs rise with each breath, the floor doesn't.
  c.save(); c.beginPath(); c.rect(-100, -300, 800, 301); c.clip(); c.scale(1, 1 + 0.028 * breath);
  const outline: Point[] = [[86, -4], [76, -30], [92, -62], [128, -82], [172, -91], [226, -99], [282, -102], [330, -90], [362, -62], [373, -30], [368, -4], [300, 0], [220, 0], [150, 0]];
  const body = fur(outline, 5, 4.6, 4);
  fill(body, cream);
  c.save(); c.clip(body);
  // Light from the upper right, like the meadow.
  fill(fur([[60, 6], [70, -26], [120, -30], [170, -24], [222, -30], [268, -22], [300, -34], [340, -22], [380, -26], [380, 8]], 8, 9, 4, 0.5), shade);
  fill(fur([[60, 6], [96, -12], [150, -11], [200, -14], [250, -9], [300, -12], [380, -8], [380, 8]], 9, 6, 4, 0.5), deep);
  fill(fur([[150, -74], [196, -88], [250, -95], [300, -96], [338, -80], [300, -84], [240, -84], [190, -78]], 10, 5, 4), light);
  // The same brown patches, seen from the side.
  fill(fur([[176, -100], [190, -76], [184, -56], [204, -44], [222, -56], [236, -48], [250, -66], [262, -74], [258, -106]], 12, 8, 4, 0.4), brown);
  fill(fur([[196, -104], [203, -78], [200, -64], [214, -58], [224, -70], [236, -66], [240, -84], [246, -106]], 13, 7, 4, 0.4), dark);
  fill(fur([[326, -100], [330, -74], [346, -58], [352, -40], [380, -40], [380, -100]], 14, 7, 4, 0.4), brown);
  fill(fur([[346, -100], [350, -72], [362, -56], [380, -50], [380, -100]], 15, 5, 4, 0.4), dark);
  const along = (x: number, y: number) => -0.12 + (x > 300 ? (x - 300) * 0.014 : 0) + (y > -40 ? 0.25 : 0);
  hairs(21, 420, [70, -104, 374, 0], along, ["#ffe5c855", "#fffbec66", "#ba836826", "#fbd4aa40"], 12, 2.4);
  hairs(22, 90, [178, -100, 256, -48], along, ["#9b795966", "#3d2a2255", "#8a6750"], 9);
  c.restore();
  // Thigh, tucked in.
  const thigh = fur([[262, -8], [256, -34], [274, -58], [306, -66], [338, -54], [352, -28], [344, -4], [300, -1]], 17, 3.4, 5);
  c.save(); c.clip(body); c.save(); c.translate(-4, 3); fill(thigh, "#b8917633"); c.restore(); c.restore();
  fill(thigh, "#ffeed7");
  c.save(); c.clip(thigh);
  fill(fur([[250, 4], [262, -18], [292, -16], [318, -24], [342, -18], [360, -22], [360, 6]], 18, 7, 4, 0.5), shade);
  fill(fur([[322, -72], [330, -56], [344, -40], [364, -38], [364, -72]], 19, 6, 4, 0.4), brown);
  hairs(23, 130, [256, -68, 352, 0], (x, y) => 0.5 + (x - 300) * 0.012 + y * 0.004, ["#ffe5c877", "#fffbec88", "#ba836833", "#d9b39a66"], 11, 2.2);
  c.restore();
  line("M260 -12 Q251 -36 273 -56", "#a57f69aa", 1.8);
  c.restore();
  // Hind foot, sticking out in front of it.
  const foot = fur([[300, -17], [262, -17], [236, -18], [224, -11], [227, -2], [246, 0], [300, 0]], 25, 1.8, 6);
  fill(foot, cream); c.save(); c.clip(foot); fill(smooth([[220, 4], [240, -5], [300, -7], [304, 4]]), shade); c.restore();
  line("M231 -5 Q227 -8 229 -12 M239 -4 Q235 -8 237 -13", "#a57f69", 1.4);

  // The other foreleg, folded under the chin.
  const arm = fur([[128, -20], [84, -17], [44, -15], [20, -17], [8, -11], [10, -2], [28, 1], [80, 0], [136, 0]], 27, 2, 6);
  fill(arm, cream); c.save(); c.clip(arm); fill(fur([[0, 6], [26, -5], [70, -7], [140, -10], [140, 6]], 28, 3, 4, 0.5), shade); c.restore();
  line("M15 -4 Q11 -8 14 -13 M24 -3 Q20 -8 23 -14", "#a57f69", 1.5);
  if (hang) paw();

  head();
  if (!hang) tail(0, 0);

  function head() {
    const twitch = pow(0.5 + 0.5 * cos(2 * a - 0.73), 20) * sin(8 * a) + mood.ear * 2.2 * sin(mood.clock * 21);
    c.save(); c.translate(74, -40); c.rotate(-0.1 + 0.014 * sin(a * 2)); c.translate(0, -1.6 * breath + mood.awake * -3);
    // Far ear, then near ear.
    const ear = (x: number, y: number, turn: number, near: boolean) => {
      c.save(); c.translate(x, y); c.rotate(turn);
      fill(fur([[-15, 7], [-9, -12], [-1, -29], [2, -30], [10, -12], [16, 8]], near ? 41 : 42, 1.8, 5), near ? "#68503b" : dark);
      fill(smooth([[-9, 5], [-5, -10], [0, -22], [6, -9], [10, 5]]), "#e79576");
      fill(smooth([[-9, 6], [-6, -7], [-2, -15], [0, 0], [3, 6]]), "#f7d4a4");
      c.restore();
    };
    ear(-17, -26, -0.32 + 0.05 * twitch, false);
    ear(23, -25, 0.36 + 0.16 * twitch, true);
    const skull: Point[] = [[-40, 6], [-38, -12], [-26, -28], [-6, -33], [16, -32], [34, -22], [43, -2], [38, 18], [20, 31], [-4, 34], [-28, 29], [-39, 18]];
    const face = fur(skull, 43, 3.6, 5);
    c.save(); c.translate(4, 4); fill(face, "#9f7a6340"); c.restore();
    fill(face, cream);
    c.save(); c.clip(face);
    fill(fur([[-50, 40], [-30, 24], [-6, 28], [18, 22], [36, 4], [52, 0], [52, 44]], 44, 5, 4, 0.5), shade);
    // The mask: brown over both eyes, with the pale blaze between them.
    fill(fur([[4, -44], [6, -22], [8, -8], [16, 5], [28, 10], [40, 6], [54, 0], [54, -44]], 45, 5, 4, 0.4), brown);
    fill(fur([[17, -44], [20, -22], [28, -12], [40, -9], [54, -12], [54, -44]], 46, 5, 4, 0.4), dark);
    fill(fur([[-54, -44], [-54, -6], [-38, 0], [-26, -4], [-18, -14], [-14, -30], [-12, -44]], 47, 5, 4, 0.4), brown);
    fill(fur([[-54, -44], [-54, -16], [-38, -13], [-27, -22], [-24, -44]], 48, 4, 4, 0.4), dark);
    hairs(24, 150, [-42, -34, 46, 34], (x, y) => Math.atan2(y + 2, x + 6), ["#fffbec55", "#ba836826", "#ffe5c855"], 8, 1.6);
    c.restore();
    // Muzzle.
    fill(fur([[-26, 12], [-19, 3], [-7, 1], [6, 4], [13, 13], [7, 23], [-7, 27], [-21, 23]], 49, 1.6, 6), light);
    fill(smooth([[-12, 5], [-6, 3], [0, 5], [-2, 9], [-6, 11.5], [-10, 9]]), "#c9705c");
    line("M-6 11 L-6 15 M-6 15 Q-10.5 20 -16 17 M-6 15 Q-1 20 5 16", "#643f36", 1.5);
    for (const [x, y] of [[-15, 13], [-18, 16], [3, 12], [6, 15]]) dot(x, y, 0.8, 0.8, "#a57f69");
    eye(-22, -5, "M-30 -5 Q-22 2 -14 -4", max(mood.awake, 0));
    eye(17, -5, "M8 -4 Q17 3 26 -5", max(mood.awake, mood.peek));
    for (let i = 0; i < 3; i++) {
      line(`M-20 ${13 + i * 3} Q-38 ${8 + i * 6} -57 ${8 + i * 9}`, "#fff7e0", 0.95);
      line(`M8 ${12 + i * 3} Q28 ${8 + i * 6} 47 ${10 + i * 8}`, "#fff7e0", 0.95);
    }
    c.restore();
  }
  function eye(x: number, y: number, closed: string, open: number) {
    if (open < 0.12) { line(closed, "#fbe3c4", 3.6); line(closed, "#33211a", 2.1); return; }
    dot(x, y, 8, 6.6 * open, "#33211a"); dot(x, y + 0.3, 6.5, 5.3 * open, "#edc44a");
    dot(x + mood.look * 2, y + 0.4, 2, 4.6 * open, "#21160f"); dot(x + mood.look * 2 + 1.4, y - 1.6 * open, 1, 1.1 * open, "#fff9e4");
  }
  // Sleep marks.
  for (let i = 0; i < 2; i++) {
    const p = ((a * 4) / tau + 1.62 - i * 0.16) % 1;
    if (!hang || p > 0.69) continue;
    const u = p / 0.69, s = 0.6 + u * 0.95;
    c.save(); c.translate(44 - u * 14 + 5 * sin(u * 5 + i), -84 - u * 34); c.rotate(0.2 - u * 0.3); c.globalAlpha = 0.9 * sin(PI * u) ** 0.72 * (1 - max(mood.awake, mood.peek * 0.8)); c.scale(s, s);
    line("M-4 -6 L4 -6 L-4 4 L5 4", "#456249", 2.6); c.restore();
  }
}

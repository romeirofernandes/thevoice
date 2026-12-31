// The hero's cat in other places and other positions. y = 0 is whatever it's lying on.
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Point = [number, number];
export const sideStage = { w: 440, h: 256, x: 24, y: 134 };
export interface SideMood {
  peek: number;
  awake: number;
  ear: number;
  clock: number;
  look: number;
}
export const asleep: SideMood = { peek: 0, awake: 0, ear: 0, clock: 0, look: 0 };
const { sin, cos, PI, max, min, pow, hypot } = Math,
  tau = PI * 2;
const cream = "#ffedd4",
  light = "#fff5e3",
  shade = "#ddbaa0",
  deep = "#af8971",
  brown = "#72533f",
  dark = "#4f392f",
  crease = "#a57f69";

function random(seed: number) {
  return (a = 0, b = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return a + ((b - a) * seed) / 4294967296;
  };
}
/** A smooth line through the points. */
function curve(points: Point[], closed: boolean, step = 3): Point[] {
  const out: Point[] = [],
    n = points.length,
    at = (i: number) => (closed ? points[(i + n) % n] : points[max(0, min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)],
      count = max(2, Math.round(hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < count; k++) {
      const t = k / count,
        u = t * t,
        v = u * t;
      out.push(
        [0, 1].map(
          j =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v),
        ) as Point,
      );
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}
/** A smooth shape. With `size`, a lock of fur now and then lifts slowly off the edge and drops back to it. */
function shape(points: Point[], size = 0, seed = 1): Path2D {
  const rand = random(seed),
    line = curve(points, true),
    path = new Path2D();
  path.moveTo(...line[0]);
  let left = 0,
    long = 0,
    tall = 0;
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i],
      [px, py] = line[i - 1],
      d = hypot(x - px, y - py) || 1;
    if (size && !left && y < -9 && i < line.length - 6 && rand() < 0.16) {
      long = left = Math.floor(rand(3, 6));
      tall = size * rand(0.5, 1);
    }
    if (left) {
      left--;
      const t = 1 - left / long,
        h = tall * t * t;
      path.lineTo(x + ((y - py) / d) * h, y - ((x - px) / d) * h);
      if (!left) path.lineTo(x - ((x - px) / d) * 2, y - ((y - py) / d) * 2);
    } else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

/** Everything the poses are painted with. */
function kit(c: Ctx, seconds: number, mood: SideMood) {
  const a = (seconds / 12) * tau,
    breath = pow(0.5 - 0.5 * cos(4 * a), 0.83);
  const of = (it: string | Path2D) => (typeof it === "string" ? new Path2D(it) : it);
  const fill = (it: string | Path2D, colour: string) => {
    c.fillStyle = colour;
    c.fill(of(it));
  };
  const line = (d: string, colour: string, width: number) => {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.stroke(new Path2D(d));
  };
  const dot = (x: number, y: number, w: number, h: number, colour: string, angle = 0) => {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, tau);
    c.fill();
  };
  const inside = (it: Path2D, paint: () => void) => {
    c.save();
    c.clip(it);
    paint();
    c.restore();
  };
  const at = (x: number, y: number, turn: number, size: number, paint: () => void) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(size, size);
    paint();
    c.restore();
  };
  /** The hero's barely-there strokes of fur. */
  const hairs = (
    seed: number,
    count: number,
    box: [number, number, number, number],
    angle: number,
    colours = ["#ffe5c841", "#fffbec48", "#ba836814", "#fbd4aa22"],
  ) => {
    const rand = random(seed);
    for (let i = 0; i < count; i++) {
      const x = rand(box[0], box[2]),
        y = rand(box[1], box[3]),
        t = angle + rand(-0.25, 0.25),
        l = rand(3, 13);
      c.strokeStyle = colours[Math.floor(rand(0, colours.length))];
      c.lineWidth = rand(0.5, 2.6);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + cos(t) * l, y + sin(t) * l);
      c.stroke();
    }
  };
  const tail = (points: Point[], wide = 21, flat?: string) => {
    const spine = curve(points, false, 4),
      n = spine.length - 1,
      ring = (i: number) => i % 8 >= 4 || i > n - 4,
      width = (i: number) => wide * (1 - (0.3 * i) / n);
    c.save();
    const pass = (colour: (i: number) => string, w: (i: number) => number, off = 0) => {
      for (let i = 0; i < n; i++) {
        const [x, y] = spine[i],
          [u, v] = spine[i + 1],
          l = hypot(u - x, v - y) || 1,
          nx = ((v - y) / l) * off * width(i),
          ny = (-(u - x) / l) * off * width(i);
        c.strokeStyle = colour(i);
        c.lineWidth = w(i);
        c.beginPath();
        c.moveTo(x + nx, y + ny);
        c.lineTo(u + nx + ((u - x) / l) * 1.5, v + ny + ((v - y) / l) * 1.5);
        c.stroke();
      }
    };
    pass(
      () => flat ?? "#432b24",
      i => width(i) + 1.8,
    );
    if (flat) return c.restore();
    pass(
      i => (ring(i) ? "#513326" : "#977052"),
      i => (i > n - 2 || i < 2 ? width(i) : 0.01),
    );
    c.lineCap = "butt";
    pass(i => (ring(i) ? "#513326" : "#977052"), width);
    pass(
      i => (ring(i) ? "#714832" : "#b18864"),
      i => width(i) * 0.3,
      0.2,
    );
    c.restore();
  };
  const eye = (x: number, y: number, closed: string, open: number) => {
    if (open < 0.12) return line(closed, "#3d2a22", 2.3);
    dot(x, y, 8, 6.8 * open, "#33211a");
    dot(x, y + 0.3, 6.6, 5.6 * open, "#edc44a");
    dot(x + mood.look * 2, y + 0.4, 2.1, 4.8 * open, "#21160f");
    dot(x + mood.look * 2 + 1.5, y - 1.7 * open, 1.1, 1.2 * open, "#fff9e4");
  };
  const head = (x: number, y: number, turn: number, size = 1, edged = false) =>
    at(x, y, turn + 0.014 * sin(a * 2), size, () => {
      const twitch = pow(0.5 + 0.5 * cos(2 * a - 0.73), 20) * sin(8 * a) + mood.ear * 2.2 * sin(mood.clock * 21);
      const ear = (left: boolean, turned: number) =>
        at(left ? -21 : 22, -22, turned, 1, () => {
          const m = left ? 1 : -1;
          c.scale(m, 1);
          fill("M-17 10 Q-17 -10 -12 -27 Q-10 -31 -6 -28 Q8 -16 17 4 L10 12Z", left ? brown : dark);
          fill("M-11 6 Q-11 -8 -9 -20 Q2 -11 9 2 L4 8Z", "#e79576");
          fill("M-11 8 Q-10 -4 -7 -13 L-4 -2 L-1 -6 L1 3 L5 0 L6 9Z", "#f7d4a4");
        });
      ear(true, -0.1 + 0.05 * twitch);
      ear(false, 0.1 + 0.16 * twitch);
      const face = shape([
        [-41, 4],
        [-37, -14],
        [-24, -28],
        [-2, -32],
        [22, -29],
        [36, -15],
        [41, 4],
        [36, 20],
        [20, 31],
        [0, 34],
        [-20, 31],
        [-36, 20],
      ]);
      if (edged) {
        c.strokeStyle = "#d3ac8f";
        c.lineWidth = 2.2;
        c.stroke(face);
        c.stroke(new Path2D("M-39 8 L-50 17 L-40 17 L-46 26 L-30 25"));
      }
      // A tuft on each cheek.
      fill("M-39 8 L-50 17 L-40 17 L-46 26 L-30 25Z", cream);
      fill("M39 8 L49 17 L40 17 L45 26 L30 25Z", shade);
      fill(face, cream);
      inside(face, () => {
        fill("M46 -4 L38 14 L34 8 L30 22 L24 17 L16 29 L8 25 L-2 32 L-14 28 L-24 34 L50 44Z", shade);
        fill("M-50 -40 L-50 4 L-38 8 L-39 2 L-30 6 L-30 0 L-20 1 L-20 -6 L-12 -9 L-12 -18 L-7 -40Z", brown);
        fill("M-50 -40 L-50 -8 L-40 -4 L-40 -11 L-31 -9 L-31 -16 L-23 -18 L-20 -40Z", dark);
        fill("M50 -40 L50 6 L39 9 L40 3 L31 7 L30 1 L20 2 L20 -5 L11 -8 L12 -18 L6 -40Z", brown);
        fill("M50 -40 L50 -6 L41 -3 L41 -10 L32 -8 L31 -15 L23 -17 L20 -40Z", dark);
        hairs(24, 90, [-40, -30, 40, 30], 1.3, ["#fffbec33", "#ba83681c", "#ffe5c833"]);
      });
      fill(
        shape([
          [-19, 14],
          [-15, 6],
          [-4, 5],
          [0, 3],
          [4, 5],
          [15, 6],
          [19, 14],
          [13, 23],
          [0, 27],
          [-13, 23],
        ]),
        light,
      );
      fill("M-6 5 Q0 2.5 6 5 Q6 9 0 12.5 Q-6 9 -6 5Z", "#c9705c");
      line("M0 12 L0 15.5 M0 15.5 Q-4 20.5 -10 18 M0 15.5 Q4 20.5 10 18", "#643f36", 1.6);
      eye(-20, -4, "M-28 -5 Q-20 3 -12 -3", mood.awake);
      eye(20, -4, "M12 -3 Q20 3 28 -5", max(mood.awake, mood.peek));
      for (let i = 0; i < 3; i++) {
        line(`M-15 ${13 + i * 3} Q-34 ${9 + i * 5} -54 ${7 + i * 9}`, "#fff9e8", 1);
        line(`M15 ${13 + i * 3} Q34 ${9 + i * 5} 54 ${7 + i * 9}`, "#fff9e8", 1);
      }
    });
  /** A paw with its toes pointing the way you turn it. */
  const toes = (x: number, y: number, turn: number, size = 1) =>
    at(x, y, turn, size, () => line("M-4.5 0 L-4 -7 M4 0 L3.6 -7", crease, 1.6));
  return { a, breath, fill, line, dot, inside, at, hairs, tail, head, toes };
}

/** Asleep on its side along the edge of something, with a paw and the tail over it. Or on the ground, without the drop. */
export function sideCat(c: Ctx, seconds: number, mood: SideMood, { hang = true } = {}) {
  c.lineCap = "round";
  c.lineJoin = "round";
  const { a, breath, fill, line, dot, inside, at, hairs, tail, head, toes } = kit(c, seconds, mood);
  // The page behind the card is nearly the cat's own colour, so it gets a thin warm edge there.
  const edge = (it: Path2D) => {
    c.strokeStyle = "#d3ac8f";
    c.lineWidth = 2.2;
    c.stroke(it);
  };
  const swing = sin(2 * a - 0.6),
    flick = pow(0.5 + 0.5 * cos(2 * a - 1), 9) * sin(6 * a);
  const spine: Point[] = hang
    ? [
        [350, -26],
        [374, -22],
        [391, -4],
        [396 + swing * 1.5, 26],
        [392 + swing * 4, 58],
        [380 + swing * 7 + flick * 5, 84],
        [361 + swing * 8 + flick * 10, 96],
      ]
    : [
        [350, -20],
        [378, -12],
        [402, -8],
        [417, -15],
        [422 + swing, -29 - flick * 4],
        [415 + swing * 2, -42 - flick * 6],
      ];
  const arm = shape([
    [-15, -30],
    [-14, 0],
    [-11, 26],
    [-14, 40],
    [-11, 52],
    [0, 57],
    [12, 53],
    [15, 41],
    [11, 27],
    [14, 4],
    [15, -20],
    [4, -32],
  ]);
  const paw = (flat?: string) =>
    at(140, -4, 0.05 * sin(2 * a + 1) + 0.03 * breath, 1, () => {
      fill(arm, flat ?? cream);
      if (flat) return;
      inside(arm, () =>
        fill("M26 -20 L15 -14 L17 -8 L10 -1 L12 5 L7 14 L9 18 L6 30 L10 38 L8 48 L2 60 L24 60Z", shade),
      );
      toes(-1, 55, 0);
    });
  if (hang) {
    c.save();
    c.beginPath();
    c.rect(-200, 0, 900, 400);
    c.clip();
    c.translate(-7, 8);
    tail(spine, 21, "#9a6d0f");
    paw("#9a6d0f");
    c.restore();
    tail(spine);
  } else {
    dot(206, 2, 200, 8, "#163e20");
    c.save();
    c.translate(-3, 5);
    tail(spine, 18, "#163e20");
    c.restore();
    tail(spine, 18);
  }

  // Shoulders, a dip, and a big round hip. It lifts with each breath and the floor stays where it is.
  c.save();
  c.beginPath();
  c.rect(-100, -300, 800, 301);
  c.clip();
  c.scale(1, 1 + 0.03 * breath);
  const body = shape(
    [
      [66, -2],
      [66, -30],
      [84, -56],
      [114, -73],
      [150, -79],
      [188, -76],
      [226, -80],
      [264, -94],
      [304, -103],
      [342, -94],
      [368, -68],
      [379, -36],
      [374, -10],
      [358, 2],
      [210, 3],
      [100, 3],
    ],
    3,
    5,
  );
  if (hang) edge(body);
  fill(body, cream);
  inside(body, () => {
    hairs(21, 330, [70, -104, 380, -6], -0.05);
    fill(
      "M60 6 L84 -22 L118 -34 L114 -27 L150 -34 L145 -26 L182 -31 L177 -23 L214 -29 L209 -20 L246 -30 L242 -20 L272 -28 L280 6Z",
      shade,
    );
    fill("M60 6 L96 -13 L136 -18 L131 -12 L172 -17 L167 -10 L210 -15 L205 -8 L262 -14 L276 6Z", deep);
    // The same brown patches, seen from the side.
    fill(
      "M152 -96 Q156 -74 168 -62 L172 -67 Q178 -51 193 -45 L193 -52 Q206 -42 222 -44 L218 -51 Q234 -52 243 -62 L237 -64 Q254 -74 260 -90 L262 -114Z",
      brown,
    );
    fill(
      "M176 -96 Q178 -78 189 -68 L192 -73 Q200 -61 214 -61 L211 -67 Q224 -68 230 -78 L225 -79 Q238 -88 240 -100 L238 -112Z",
      dark,
    );
    fill(
      "M326 -114 Q324 -92 336 -80 L341 -84 Q340 -66 353 -56 L357 -61 Q358 -46 371 -38 L375 -43 L380 -30 L400 -34 L400 -114Z",
      brown,
    );
    fill("M344 -114 Q344 -95 355 -86 L358 -90 Q359 -74 370 -66 L373 -71 Q375 -58 384 -52 L400 -56 L400 -114Z", dark);
    fill("M92 -60 L122 -73 L156 -76 L146 -70 L164 -70 L136 -64 L142 -60 L112 -56 L116 -52Z", light);
    // The hip: a soft fold, and shade gathering under it.
    fill(
      "M272 6 L262 -8 L276 -10 L274 -20 L292 -14 L292 -22 L314 -15 L316 -23 L338 -16 L342 -24 L360 -18 L366 -28 L392 -22 L392 6Z",
      shade,
    );
    line("M288 -72 Q262 -58 262 -24", "#cfa88d", 2.4);
  });
  c.restore();
  // The hind foot, out in front.
  const foot = shape([
    [292, -18],
    [262, -19],
    [238, -20],
    [224, -13],
    [226, -3],
    [244, 1],
    [292, 1],
  ]);
  fill(foot, cream);
  inside(foot, () => fill("M216 4 L240 -5 L262 -4 L258 -8 L284 -6 L280 -10 L304 -8 L304 6Z", shade));
  toes(229, -8, -PI / 2, 0.8);

  if (hang) paw();
  // The other foreleg, folded under the chin.
  const under = shape([
    [126, -20],
    [84, -18],
    [44, -17],
    [20, -18],
    [8, -11],
    [10, -2],
    [28, 1.5],
    [80, 1.5],
    [128, 1],
  ]);
  if (hang) edge(under);
  fill(under, cream);
  inside(under, () => fill("M4 6 L30 -4 L60 -5 L55 -9 L90 -7 L85 -12 L140 -10 L140 6Z", shade));
  toes(13, -8, -PI / 2, 0.85);
  head(76, -40 - 1.6 * breath - mood.awake * 3, -0.1, 1, hang);

  // Sleep marks.
  for (let i = 0; i < 2; i++) {
    const p = ((a * 4) / tau + 1.62 - i * 0.16) % 1;
    if (!hang || p > 0.69) continue;
    const u = p / 0.69,
      s = 0.6 + u * 0.95;
    c.save();
    c.translate(20 - u * 12 + 4 * sin(u * 5 + i), -88 - u * 32);
    c.rotate(0.2 - u * 0.3);
    c.globalAlpha = 0.9 * sin(PI * u) ** 0.72 * (1 - max(mood.awake, mood.peek * 0.8));
    c.scale(s, s);
    line("M-4 -6 L4 -6 L-4 4 L5 4", "#456249", 2.6);
    c.restore();
  }
}

/** Paws under, facing you. */
export function loafCat(c: Ctx, seconds: number, mood: SideMood) {
  c.lineCap = "round";
  c.lineJoin = "round";
  const { fill, dot, inside, hairs, tail, head, toes } = kit(c, seconds, mood);
  dot(4, 1, 122, 10, "#163e20");
  const body = shape(
    [
      [-92, 2],
      [-102, -30],
      [-90, -68],
      [-56, -96],
      [-6, -106],
      [46, -100],
      [86, -72],
      [102, -32],
      [94, 2],
      [0, 4],
    ],
    3,
    6,
  );
  fill(body, cream);
  inside(body, () => {
    hairs(31, 260, [-100, -108, 100, 0], 1.3);
    fill(
      "M-110 8 L-104 -20 L-84 -14 L-86 -24 L-58 -14 L-58 -24 L-28 -14 L30 -14 L34 -26 L56 -18 L60 -32 L78 -26 L84 -46 L110 -50 L110 8Z",
      shade,
    );
    fill("M-110 8 L-90 -6 L-60 -4 L-60 -10 L60 -10 L62 -14 L84 -10 L90 -22 L110 -24 L110 8Z", deep);
    fill(
      "M20 -116 Q24 -92 38 -82 L42 -87 Q46 -70 60 -62 L63 -68 Q70 -54 84 -48 L86 -54 L96 -42 L114 -46 L114 -116Z",
      brown,
    );
    fill("M38 -116 Q44 -98 56 -92 L59 -97 Q64 -82 78 -76 L80 -82 Q88 -70 100 -66 L114 -68 L114 -116Z", dark);
    fill("M-114 -58 Q-96 -54 -86 -62 L-90 -66 Q-74 -70 -68 -82 L-73 -84 Q-60 -92 -58 -112 L-114 -112Z", brown);
  });
  tail(
    [
      [92, -14],
      [98, -4],
      [80, 0],
      [54, 0],
      [34, -3],
    ],
    17,
  );
  for (const x of [-19, 17]) {
    const paw = shape([
      [x - 16, 1],
      [x - 17, -8],
      [x - 8, -15],
      [x + 8, -15],
      [x + 17, -8],
      [x + 16, 1],
      [x, 4],
    ]);
    fill(paw, cream);
    inside(paw, () =>
      fill(`M${x + 4} 6 L${x + 6} -4 L${x + 12} -2 L${x + 13} -12 L${x + 20} -12 L${x + 20} 6Z`, shade),
    );
    toes(x, 2, 0, 0.8);
  }
  head(-2, -52, 0.05, 1.12);
}

/** Rolled up, nose under tail. */
export function curlCat(c: Ctx, seconds: number, mood: SideMood) {
  c.lineCap = "round";
  c.lineJoin = "round";
  const { fill, line, dot, inside, hairs, tail, head } = kit(c, seconds, mood);
  dot(2, 0, 128, 12, "#163e20");
  const body = shape(
    [
      [-108, -26],
      [-104, -60],
      [-74, -90],
      [-26, -104],
      [30, -102],
      [80, -84],
      [108, -50],
      [106, -18],
      [76, 2],
      [10, 6],
      [-60, 4],
      [-96, -6],
    ],
    3,
    9,
  );
  fill(body, cream);
  inside(body, () => {
    hairs(41, 340, [-110, -106, 110, 0], 0.15);
    fill(
      "M-120 -20 L-80 -12 L-40 -18 L-44 -26 L-8 -18 L-10 -28 L28 -20 L28 -30 L62 -26 L64 -38 L88 -36 L92 -50 L120 -54 L120 12 L-120 12Z",
      shade,
    );
    fill(
      "M-44 -116 Q-40 -92 -26 -80 L-22 -85 Q-14 -68 4 -63 L3 -70 Q18 -60 36 -64 L31 -70 Q48 -74 54 -86 L49 -87 Q62 -96 64 -118Z",
      brown,
    );
    fill("M-22 -116 Q-18 -97 -6 -88 L-3 -93 Q6 -80 21 -80 L18 -86 Q32 -87 37 -97 L32 -99 L42 -116Z", dark);
    fill("M72 -106 Q70 -86 81 -76 L85 -81 Q86 -64 98 -56 L101 -61 L106 -44 L124 -46 L124 -106Z", brown);
    line("M44 -66 Q14 -50 18 -22", "#cfa88d", 2.4);
  });
  head(-56, -34, -0.36, 1);
  tail(
    [
      [98, -34],
      [92, -14],
      [66, -3],
      [28, -1],
      [-8, -3],
      [-32, -9],
    ],
    21,
  );
}

/** Flat on the grass with a leg in every corner, from above. */
export function flopCat(c: Ctx, seconds: number, mood: SideMood) {
  c.lineCap = "round";
  c.lineJoin = "round";
  const { fill, line, inside, at, hairs, tail, head, toes } = kit(c, seconds, mood);
  const leg = shape([
    [-13, -8],
    [-11, 22],
    [-13, 40],
    [-9, 51],
    [0, 54],
    [9, 51],
    [13, 40],
    [11, 22],
    [14, -8],
    [0, -18],
  ]);
  const body = shape(
    [
      [-96, -54],
      [-72, -82],
      [-20, -88],
      [36, -92],
      [84, -84],
      [110, -54],
      [84, -24],
      [36, -16],
      [-20, -20],
      [-72, -26],
    ],
    3,
    12,
  );
  const legs: [number, number, number, number, boolean][] = [
    [-50, -72, PI - 0.75, 0.94, true],
    [74, -72, PI + 0.85, 1, true],
    [-52, -36, 0.75, 1, false],
    [76, -38, -0.85, 1.06, false],
  ];
  const end: Point[] = [
    [102, -58],
    [124, -68],
    [146, -66],
    [158, -50],
    [156, -34],
  ];
  c.save();
  c.translate(-7, 8);
  fill(body, "#163e20");
  tail(end, 18, "#163e20");
  for (const [x, y, turn, size] of legs) at(x, y, turn, size, () => fill(leg, "#163e20"));
  at(-104, -52, -0.5, 1, () =>
    fill(
      shape([
        [-41, 4],
        [-24, -28],
        [22, -29],
        [41, 4],
        [20, 31],
        [-20, 31],
      ]),
      "#163e20",
    ),
  );
  c.restore();
  tail(end, 18);
  for (const [x, y, turn, size, far] of legs)
    at(x, y, turn, size, () => {
      fill(leg, cream);
      inside(leg, () =>
        fill(
          far
            ? "M-20 -20 L-6 -10 L-9 -2 L-4 10 L-8 16 L-4 28 L-8 36 L-3 46 L-6 58 L-24 58Z"
            : "M20 -20 L6 -10 L9 -2 L4 10 L8 16 L4 28 L8 36 L3 46 L6 58 L24 58Z",
          shade,
        ),
      );
      toes(0, 52, 0, 0.9);
    });
  fill(body, cream);
  inside(body, () => {
    hairs(51, 300, [-94, -96, 114, -14], 0.05);
    fill(
      "M-100 -10 L-84 -34 L-56 -30 L-58 -40 L-20 -32 L-22 -42 L16 -33 L14 -43 L50 -34 L52 -44 L84 -36 L88 -46 L120 -40 L120 -4Z",
      shade,
    );
    fill(
      "M-34 -106 Q-31 -82 -18 -71 L-14 -76 Q-6 -59 11 -56 L9 -63 Q24 -58 36 -65 L31 -69 Q46 -74 50 -87 L52 -106Z",
      brown,
    );
    fill("M-14 -106 Q-12 -88 0 -80 L3 -85 Q12 -73 26 -77 L22 -82 Q32 -86 34 -106Z", dark);
    fill("M78 -100 Q77 -80 88 -70 L92 -75 Q93 -58 104 -50 L107 -55 L112 -42 L128 -46 L128 -100Z", brown);
  });
  head(-104, -54, -0.5, 1);
}

/** Sat up. This one isn't sleeping. */
export function sitCat(c: Ctx, seconds: number, mood: SideMood) {
  c.lineCap = "round";
  c.lineJoin = "round";
  const { fill, line, dot, inside, hairs, tail, head, toes } = kit(c, seconds, mood);
  dot(8, 0, 88, 10, "#163e20");
  tail(
    [
      [44, -16],
      [72, -10],
      [90, -20],
      [94, -42],
      [84, -60],
    ],
    18,
  );
  const body = shape(
    [
      [-58, 0],
      [-64, -30],
      [-50, -66],
      [-36, -104],
      [-18, -128],
      [18, -128],
      [36, -104],
      [50, -66],
      [64, -30],
      [58, 0],
      [0, 4],
    ],
    3,
    14,
  );
  fill(body, cream);
  inside(body, () => {
    hairs(61, 260, [-64, -130, 64, 0], 1.45);
    fill("M70 -130 L30 -112 L34 -98 L26 -90 L34 -72 L25 -62 L36 -44 L28 -32 L40 -18 L34 6 L80 6Z", shade);
    fill("M70 -116 L38 -104 L46 -92 L38 -82 L50 -70 L42 -58 L56 -48 L50 -34 L80 -30Z", brown);
    fill("M-70 -110 L-42 -100 L-46 -86 L-38 -78 L-50 -66 L-44 -54 L-60 -46 L-80 -50Z", brown);
    line("M-40 -46 Q-22 -34 -28 -6 M40 -46 Q22 -34 28 -6", "#cfa88d", 2.2);
    fill("M-22 -110 L-14 -84 L-8 -94 L-2 -74 L5 -92 L12 -82 L22 -110Z", light);
  });
  for (const x of [-14, 14]) {
    const paw = shape([
      [x - 13, -66],
      [x - 11, -30],
      [x - 14, -8],
      [x - 8, 3],
      [x + 8, 3],
      [x + 14, -8],
      [x + 11, -30],
      [x + 13, -66],
    ]);
    fill(paw, cream);
    inside(paw, () =>
      fill(
        `M${x + 18} -70 L${x + 5} -56 L${x + 9} -48 L${x + 4} -36 L${x + 8} -28 L${x + 4} -14 L${x + 8} 6 L${x + 20} 6Z`,
        shade,
      ),
    );
    toes(x, 1, 0, 0.8);
  }
  line("M0 -58 L0 -8", "#cfa88d", 1.8);
  head(0, -142, 0, 1.04);
}

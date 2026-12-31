import { getTurf, onTurf } from "./hero.js";

/** Another painting of the hero's meadow, in the same light. */
export interface FieldOptions {
  /** Draws on top of the grass, in CSS pixels. */
  paint?: (c: CanvasRenderingContext2D, view: View) => void;
}
export interface View {
  width: number;
  height: number;
  seconds: number;
  still: boolean;
  pointer: { x: number; y: number; force: number };
  lean: (x: number, y: number, phase?: number) => number;
}
const { sin, cos, PI, max, min, abs, exp, pow } = Math;
const tau = PI * 2;
export function dice(seed: number) {
  const next = (a = 0, b = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return a + ((b - a) * seed) / 4294967296;
  };
  return Object.assign(next, { pick: <T>(items: readonly T[]) => items[Math.floor(next(0, items.length))] });
}
const layer = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = max(1, Math.round(width));
  canvas.height = max(1, Math.round(height));
  return canvas;
};

const pointer = { x: -999, y: -999, force: 0 };
let listening = 0;
const move = (event: PointerEvent) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.force = 1;
};

export function mountField(canvas: HTMLCanvasElement, options: FieldOptions) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    last = 0,
    seconds = 0,
    seen = false,
    near = false,
    gone = false,
    painted = "";
  let render: (() => void) | undefined;

  const build = () => {
    const turf = getTurf(),
      box = canvas.getBoundingClientRect();
    if (!turf || !box.width || !box.height || gone) return;
    painted = `${Math.round(box.width)}x${Math.round(box.height)}`;
    const W = box.width,
      H = box.height,
      scale = min(1.4, devicePixelRatio || 1);
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const c = canvas.getContext("2d")!,
      rand = dice(4099 + Math.round(H));

    // The ground, laid like overlapping strips of the same painting.
    const ground = layer(canvas.width, canvas.height),
      g = ground.getContext("2d")!;
    g.scale(scale, scale);
    const size = max(W / turf.W, 0.86),
      strip = turf.H * size,
      width = turf.W * size,
      overlap = 260;
    for (let y = 0, i = 0; y < H; y += strip - overlap, i++) {
      const piece = layer(W, strip),
        p = piece.getContext("2d")!;
      p.save();
      if (i % 2 === 0) {
        p.translate(W, 0);
        p.scale(-1, 1);
      }
      p.drawImage(turf.ground, (W - width) / 2, 0, width, strip);
      p.restore();
      if (i) {
        p.globalCompositeOperation = "destination-in";
        const fade = p.createLinearGradient(0, 0, 0, overlap);
        fade.addColorStop(0, "#0000");
        fade.addColorStop(1, "#000");
        p.fillStyle = fade;
        p.fillRect(0, 0, W, strip);
      }
      g.drawImage(piece, 0, y, W, strip);
    }

    type Clump = {
      x: number;
      y: number;
      h: number;
      slant: number;
      phase: number;
      sprite: CanvasImageSource;
      alpha: number;
    };
    const clumps: Clump[] = [];
    const add = (x: number, y: number, h: number, shade: number, alpha: number) =>
      clumps.push({
        x,
        y,
        h,
        slant: rand(-0.56, 0.21),
        phase: rand(-0.75, 0.75),
        alpha,
        sprite: turf.sprites[Math.floor(rand(0, 32)) + shade * 32],
      });
    for (let base = 20, row = 0; base < H + 50; base += rand(52, 92), row++) {
      const slope = rand(0.03, 0.15),
        tall = rand(12, 34);
      for (let x = -24; x < W + 26; x += rand(11, 28))
        add(
          x,
          base + (x - W / 2) * slope * 0.6 + 5 * sin(x * 0.026 + base),
          tall * rand(0.5, 1.5) * (0.7 + 0.31 * sin(x * 0.028 + row)),
          rand() < 0.27 ? 1 : 2,
          0.68,
        );
    }
    clumps.sort((a, b) => a.y - b.y);

    // The hero's shade: dark behind the words, then a clearing.
    const words = canvas.parentElement!.querySelector<HTMLElement>(".pitch"),
      low = words ? words.getBoundingClientRect().bottom - box.top : 0;
    const shade = c.createLinearGradient(0, 0, 0, low + 150);
    for (const [at, colour] of [
      [0, "#062e23b8"],
      [0.45, "#0c3727c4"],
      [0.72, "#10342196"],
      [0.93, "#0c392210"],
      [1, "#0c392200"],
    ] as const)
      shade.addColorStop(at, colour);

    render = () => {
      const spot = canvas.getBoundingClientRect(),
        px = pointer.x - spot.left,
        py = pointer.y - spot.top,
        a = (seconds / 12) * tau;
      const lean = (x: number, y: number, phase = 0) => {
        const pulse = pow(0.5 + 0.5 * sin(2 * a - x * 0.0076 - y * 0.004), 4),
          dx = x - px,
          dy = y - py;
        const touch =
          pointer.force > 0.003 && abs(dx) < 170 && abs(dy) < 170
            ? (exp(-(dx * dx + dy * dy) / 8000) * pointer.force * dx) / 26
            : 0;
        return (
          0.25 +
          0.3 * sin(3 * a - 0.0125 * x + 0.0084 * y + phase * 0.4) +
          0.49 * pulse +
          0.085 * sin(a * 6 - x * 0.021 + phase) +
          touch
        );
      };
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(ground, 0, 0);
      // Only what's on screen gets blown about.
      const top = -spot.top - 120,
        bottom = innerHeight - spot.top + 120;
      for (const b of clumps) {
        if (!reduced.matches && (b.y < top || b.y > bottom)) continue;
        const bend = lean(b.x, b.y, b.phase) + b.slant,
          h = b.h / (1 + 0.23 * bend * bend);
        c.globalAlpha = b.alpha;
        c.setTransform(scale, 0, -bend * scale, scale, b.x * scale, b.y * scale);
        c.drawImage(b.sprite, -b.h * 0.59, -h * 1.27, b.h * 1.18, h * 1.44);
      }
      c.globalAlpha = 1;
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.fillStyle = shade;
      c.fillRect(0, 0, W, low + 150);
      options.paint?.(c, {
        width: W,
        height: H,
        seconds,
        still: reduced.matches,
        pointer: { x: px, y: py, force: pointer.force },
        lean,
      });
    };
    render();
  };
  const drop = () => {
    render = undefined;
    painted = "";
    canvas.width = canvas.height = 1;
  };
  const tick = (now: number) => {
    if (gone || !seen || document.hidden || reduced.matches) {
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
    if (now - last < 31) return;
    const dt = min(0.1, (now - last) / 1000);
    last = now;
    seconds = (seconds + dt) % 48;
    pointer.force *= exp(-dt * 2.65);
    render?.();
  };
  const start = () => {
    if (!frame && seen && !reduced.matches) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const refresh = () => {
    if (near) {
      build();
      start();
    }
  };
  // Painted when it's about a screen away, let go when it's far behind.
  const approach = new IntersectionObserver(
    ([entry]) => {
      near = entry.isIntersecting;
      if (near && !render) refresh();
      else if (!near) drop();
    },
    { rootMargin: "130% 0px" },
  );
  const view = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    start();
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const resize = new ResizeObserver(() => {
    const box = canvas.getBoundingClientRect();
    if (!render || painted === `${Math.round(box.width)}x${Math.round(box.height)}`) return;
    clearTimeout(timer);
    timer = setTimeout(refresh, 90);
  });
  approach.observe(canvas);
  view.observe(canvas);
  resize.observe(canvas);
  const off = onTurf(() => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 60);
  });
  document.addEventListener("visibilitychange", start);
  reduced.addEventListener("change", start);
  if (!listening++) addEventListener("pointermove", move, { passive: true });
  void document.fonts.ready.then(refresh);
  return {
    /** Draw once now. Needed when motion is off and something on it changed. */
    redraw() {
      if (!frame) render?.();
    },
    destroy() {
      gone = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      approach.disconnect();
      view.disconnect();
      resize.disconnect();
      off();
      document.removeEventListener("visibilitychange", start);
      reduced.removeEventListener("change", start);
      if (!--listening) removeEventListener("pointermove", move);
    },
  };
}

/** The hero's daisy. */
export function daisy(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  s: number,
  colour: string,
  bend: number,
) {
  const u = x + bend * h,
    v = y - h / (1 + 0.18 * bend * bend);
  c.strokeStyle = "#537f24";
  c.lineWidth = max(1.35, s * 0.62);
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x, y - h * 0.47, u, v);
  c.stroke();
  c.fillStyle = colour;
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5 + 0.31;
    c.beginPath();
    c.ellipse(u + s * 2 * cos(a), v + s * 1.46 * sin(a), s * 1.85, s * 1.07, a, 0, tau);
    c.fill();
  }
  c.fillStyle = "#edb82f";
  c.beginPath();
  c.ellipse(u, v, s * 1.3, s, 0, 0, tau);
  c.fill();
  return { u, v };
}

/** Where the paint stops and the paper starts: dry brush strokes, thinning out. */
export function brush(c: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const rand = dice(seed),
    line = (x: number) => h * (0.62 + 0.09 * sin(x * 0.0052 + seed) + 0.05 * sin(x * 0.017 + seed * 2));
  c.fillStyle = "#fff9e4";
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, line(x));
  c.lineTo(w, h);
  c.fill();
  for (let i = 0; i < w * 0.5; i++) {
    const x = rand(-60, w + 60),
      up = pow(rand(), 2.6),
      y = line(x) - up * h * 0.52 + rand(-2, 6),
      long = rand(14, 130) * (1 - up * 0.6),
      thick = rand(0.8, 5.2) * (1 - up * 0.72),
      tilt = rand(-0.05, 0.035);
    c.beginPath();
    c.moveTo(x - long, y);
    c.quadraticCurveTo(x, y - thick + tilt * long, x + long, y + tilt * long * 2);
    c.quadraticCurveTo(x, y + thick + tilt * long, x - long, y);
    c.fill();
  }
}

import type { Painter, Place, Target, Turf } from "./meadow.js";
import type { Order, Reply } from "./meadow.worker.js";

let turf: Turf | undefined,
  ask: (() => void) | undefined,
  wanted = false;
const waiting = new Set<() => void>();
/** The hero's grass, for the other paintings. Undefined the first time: it gets fetched, and onTurf says when it's here. */
export const getTurf = () => {
  if (!turf && !wanted) {
    wanted = true;
    ask?.();
  }
  return turf;
};
export function onTurf(run: () => void) {
  waiting.add(run);
  return () => void waiting.delete(run);
}
const arrived = (next: Turf | undefined) => {
  turf = next;
  for (const run of waiting) run();
};

/** Paints the hero into `host`, off the main thread wherever the browser can. */
export function mountHero(host: HTMLElement, place?: Place) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = host.appendChild(document.createElement("canvas"));
  let send: (order: Order, move?: Transferable[]) => void = () => {},
    worker: Worker | undefined,
    gone = false,
    seen = true,
    size = "",
    timer: ReturnType<typeof setTimeout> | undefined;
  let level: { current: number } | undefined,
    polling = 0,
    moved: [number, number] | undefined,
    state: Partial<Target> = {};
  // Safari shows a worker's first picture well after it's drawn. Look for paint before fading over the still one.
  const speck = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const show = () => {
    if (gone || "ready" in canvas.dataset) return;
    speck.drawImage(canvas, 0, 0, 1, 1);
    if (speck.getImageData(0, 0, 1, 1).data[3] > 250) canvas.dataset.ready = "";
    else requestAnimationFrame(show);
  };
  const ready = () => {
    requestAnimationFrame(show);
    if (wanted) ask?.();
  };
  const layout = () => {
    const width = host.offsetWidth,
      height = host.offsetHeight,
      next = `${width}x${height}`;
    if (!width || !height || next === size) return;
    size = next;
    send({ size: { width, height, density: devicePixelRatio || 1 } });
  };
  const run = () => send({ run: [seen && !document.hidden, reduced.matches] });
  const begin = () => {
    layout();
    send({ set: state });
    run();
    ask = () => send({ turf: true });
    if (wanted) ask();
  };
  if ("transferControlToOffscreen" in canvas && typeof OffscreenCanvas !== "undefined") {
    worker = new Worker(new URL("./meadow.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if ("ready" in data) ready();
      else arrived(data.turf);
    };
    send = (order, move = []) => worker!.postMessage(order, move);
    const paper = canvas.transferControlToOffscreen();
    send({ canvas: paper, place }, [paper]);
    begin();
  } else
    void import("./meadow.js").then(({ paintMeadow }) => {
      if (gone) return;
      const painter: Painter = paintMeadow(canvas, ready, place);
      send = order => {
        if ("size" in order) painter.size(order.size);
        else if ("set" in order) painter.set(order.set);
        else if ("point" in order) painter.point(...order.point);
        else if ("run" in order) painter.run(...order.run);
        else if ("turf" in order) arrived(painter.turf());
      };
      begin();
    });
  const move = (event: PointerEvent) => {
    if (!seen) return;
    const box = host.getBoundingClientRect();
    if (event.clientY > box.bottom) return;
    if (!moved)
      requestAnimationFrame(() => {
        if (moved && !gone) send({ point: moved });
        moved = undefined;
      });
    moved = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height];
  };
  const hear = () => {
    polling = level && !gone ? requestAnimationFrame(hear) : 0;
    send({ set: { level: level?.current ?? 0 } });
  };
  const resize = new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(layout, 110);
  });
  const view = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    run();
  });
  resize.observe(host);
  view.observe(host);
  addEventListener("pointermove", move, { passive: true });
  document.addEventListener("visibilitychange", run);
  reduced.addEventListener("change", run);
  return {
    set(next: { peek: number; awake: number }) {
      state = { ...state, ...next };
      send({ set: next });
    },
    /** Point the ear at a loudness that changes on its own. Nothing when nobody's talking. */
    listen(next: { current: number } | undefined) {
      level = next;
      if (!polling) hear();
    },
    destroy() {
      gone = true;
      ask = undefined;
      clearTimeout(timer);
      cancelAnimationFrame(polling);
      send = () => {};
      worker?.terminate();
      resize.disconnect();
      view.disconnect();
      canvas.remove();
      removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", run);
      reduced.removeEventListener("change", run);
    },
  };
}

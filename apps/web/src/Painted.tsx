import { useCallback, useEffect, useRef } from "react";
import { brush, mountField, type FieldOptions } from "./field.js";
import { mountMeadow, stage } from "./meadow.js";

/** The ragged edge of a painting. Goes over its top or bottom. */
export function Edge({ side, seed }: { side: "top" | "bottom"; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const draw = () => {
      const width = canvas.offsetWidth, height = canvas.offsetHeight, scale = Math.min(2, devicePixelRatio || 1);
      if (!width || !height) return;
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
      const c = canvas.getContext("2d")!;
      c.scale(scale, scale); brush(c, width, height, seed);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [seed]);
  return <canvas ref={ref} className="edge" data-side={side} aria-hidden="true" />;
}

/** More of the hero's meadow, filling its parent. */
export function Field(options: FieldOptions & { handle?: { current: { redraw(): void } | undefined } }) {
  const ref = useRef<HTMLCanvasElement>(null), latest = useRef(options);
  latest.current = options;
  useEffect(() => {
    const made = mountField(ref.current!, { paint: (c, view) => latest.current.paint?.(c, view) });
    if (latest.current.handle) latest.current.handle.current = made;
    return () => made.destroy();
  }, []);
  return <canvas ref={ref} className="field" aria-hidden="true" />;
}

export interface CatState { level: { current: number }; busy: boolean; awake: boolean }
function useCat(alone: boolean, { level, busy, awake }: CatState) {
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<ReturnType<typeof mountMeadow>>(undefined);
  useEffect(() => { const made = scene.current = mountMeadow(canvas.current!, { alone }); made.listen(level); return () => made.destroy(); }, [level, alone]);
  useEffect(() => scene.current?.set({ peek: busy ? 0.8 : 0, awake: awake ? 1 : 0 }), [busy, awake]);
  return canvas;
}
/** The hero: the meadow with the cat in it. */
export const Meadow = (state: CatState) => <canvas ref={useCat(false, state)} aria-hidden="true" />;
/** The same cat, lying on something else. */
export const Cat = (state: CatState) => <canvas ref={useCat(true, state)} className="cat-on-top" style={{ aspectRatio: `${stage.w} / ${stage.h}` }} aria-hidden="true" />;

/** The tall grass at the very end. It's heavy, so it's fetched when someone gets near it. */
export function Grass() {
  const ref = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    let stop: (() => void) | undefined, gone = false;
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      // No WebGL just means no grass. The page still ends properly.
      void import("./grass.js").then(({ mountGrass }) => { if (!gone) { stop = mountGrass(node); node.dataset.grown = ""; } }).catch(() => {});
    }, { rootMargin: "120% 0px" });
    near.observe(node);
    return () => { gone = true; near.disconnect(); stop?.(); };
  }, []);
  return <div ref={ref} className="grass" aria-hidden="true" />;
}

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { SharedLayoutBg } from "@/components/motion/shared-layout-bg";
import { mountField, type FieldOptions } from "./field.js";
import { mountHero } from "./hero.js";
import tall from "./paint/tall.webp";
import wide from "./paint/wide.webp";
import docsTall from "./paint/docs-tall.webp";
import docsWide from "./paint/docs-wide.webp";
import { sideCat, sideStage } from "./cats.js";
import { docsPlace } from "./place.js";

/** The ragged edge of a painting. Goes over its top or bottom. */
export const Edge = ({ side, flip = false }: { side: "top" | "bottom"; flip?: boolean }) => (
  <div className="edge" data-side={side} data-flip={flip} aria-hidden="true" />
);

/** More of the hero's meadow, filling its parent. */
export function Field(options: FieldOptions & { handle?: { current: { redraw(): void } | undefined } }) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(options);
  latest.current = options;
  useEffect(() => {
    const made = mountField(ref.current!, { paint: (c, view) => latest.current.paint?.(c, view) });
    if (latest.current.handle) latest.current.handle.current = made;
    return () => made.destroy();
  }, []);
  return <canvas ref={ref} className="field" aria-hidden="true" />;
}

export interface CatState {
  level: { current: number };
  hearing: boolean;
  busy: boolean;
  awake: boolean;
}
/** The hero: the meadow with the cat in it. A picture first, then the same thing alive on top. */
export function Meadow({ level, hearing, busy, awake, docs = false }: CatState & { docs?: boolean }) {
  const place = useRef<HTMLDivElement>(null),
    scene = useRef<ReturnType<typeof mountHero>>(undefined);
  useEffect(() => {
    const made = (scene.current = mountHero(place.current!, docs ? docsPlace : undefined));
    return () => made.destroy();
  }, [docs]);
  useEffect(() => scene.current?.listen(hearing ? level : undefined), [hearing, level]);
  useEffect(() => scene.current?.set({ peek: busy ? 0.8 : 0, awake: awake ? 1 : 0 }), [busy, awake]);
  return (
    <div ref={place} className="meadow" aria-hidden="true">
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet={docs ? docsTall : tall} />
        <img src={docs ? docsWide : wide} alt="" fetchPriority="high" decoding="sync" />
      </picture>
    </div>
  );
}

const silence = { current: 0 };
/** The top of the docs: the same meadow, with room for a title. */
export const DocsMeadow = () => <Meadow docs level={silence} hearing={false} busy={false} awake={false} />;

/** The same cat, asleep on its side along the top of something. */
export function SideCat(state: CatState) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(state),
    nudge = useRef<() => void>(undefined);
  latest.current = state;
  useEffect(() => {
    const canvas = ref.current!,
      c = canvas.getContext("2d")!,
      reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const mood = { peek: 0, awake: 0, ear: 0, clock: 0, look: 0 };
    let frame = 0,
      last = 0,
      seconds = 0,
      seen = false,
      width = 0;
    const draw = () => {
      const scale = canvas.width / sideStage.w;
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.clearRect(0, 0, sideStage.w, sideStage.h);
      c.translate(sideStage.x, sideStage.y);
      sideCat(c, seconds, mood);
    };
    const tick = (now: number) => {
      frame = 0;
      if (!seen || document.hidden || reduced.matches) return;
      frame = requestAnimationFrame(tick);
      if (now - last < 31) return;
      const dt = Math.min(0.1, (now - last) / 1000),
        { busy, awake, hearing, level } = latest.current,
        ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-dt * speed));
      last = now;
      seconds = (seconds + dt) % 48;
      mood.clock += dt;
      mood.ear = ease(mood.ear, hearing ? level.current : 0, 14);
      mood.peek = ease(mood.peek, busy ? 0.8 : 0, 7);
      mood.awake = ease(mood.awake, awake ? 1 : 0, 6);
      draw();
    };
    const go = () => {
      if (reduced.matches) {
        mood.peek = latest.current.busy ? 0.8 : 0;
        mood.awake = latest.current.awake ? 1 : 0;
        if (width) draw();
      } else if (seen && !frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    nudge.current = go;
    const size = new ResizeObserver(() => {
      if (canvas.offsetWidth === width) return;
      width = canvas.offsetWidth;
      canvas.width = Math.round(width * Math.min(2, devicePixelRatio || 1));
      canvas.height = Math.round((canvas.width * sideStage.h) / sideStage.w);
      draw();
    });
    const view = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      go();
    });
    size.observe(canvas);
    view.observe(canvas);
    document.addEventListener("visibilitychange", go);
    reduced.addEventListener("change", go);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      view.disconnect();
      document.removeEventListener("visibilitychange", go);
      reduced.removeEventListener("change", go);
    };
  }, []);
  useEffect(() => nudge.current?.(), [state.busy, state.awake]);
  return (
    <canvas
      ref={ref}
      className="side-cat"
      style={{ aspectRatio: `${sideStage.w} / ${sideStage.h}` }}
      aria-hidden="true"
    />
  );
}

/** The tall grass at the very end. It's heavy, so it's fetched when someone gets near it. */
function Grass() {
  const ref = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    let stop: (() => void) | undefined,
      gone = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        // No WebGL just means no grass. The page still ends properly.
        void import("./grass.js")
          .then(({ mountGrass }) => {
            if (!gone) {
              stop = mountGrass(node);
              node.dataset.grown = "";
            }
          })
          .catch(() => {});
      },
      { rootMargin: "120% 0px" },
    );
    near.observe(node);
    return () => {
      gone = true;
      near.disconnect();
      stop?.();
    };
  }, []);
  return <div ref={ref} className="grass" aria-hidden="true" />;
}

/** How both pages end: the name sunk in the grass, and somewhere to go next. */
export function Lawn({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="lawn">
        <p className="sunk" aria-hidden="true">
          the voice
        </p>
        <Grass />
      </div>
      <SharedLayoutBg className="ends" pillClassName="glide" inset={0}>
        {children}
      </SharedLayoutBg>
    </>
  );
}
/** The docs' own links under it. */
export const DocsEnd = () => (
  <Lawn>
    <a href="/">Home</a>
    <a href="/llms-full.txt">Plain text</a>
    <a href="/skill.md">Agent skill</a>
  </Lawn>
);

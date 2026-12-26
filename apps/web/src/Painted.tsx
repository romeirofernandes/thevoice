import { useEffect, useRef } from "react";
import { mountField, type FieldOptions } from "./field.js";

/** A canvas behind its parent, repainted when the size changes. */
export function Painted({ paint, bleed = 0, className = "" }: { paint: (c: CanvasRenderingContext2D, width: number, height: number) => void; bleed?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), latest = useRef(paint);
  latest.current = paint;
  useEffect(() => {
    const canvas = ref.current!;
    const draw = () => {
      const width = canvas.offsetWidth, height = canvas.offsetHeight, scale = Math.min(2, devicePixelRatio || 1);
      if (!width || !height) return;
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
      const c = canvas.getContext("2d")!;
      c.scale(scale, scale); latest.current(c, width, height);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [paint]);
  return <canvas ref={ref} aria-hidden="true" className={`painted ${className}`} style={bleed ? { inset: -bleed, width: `calc(100% + ${bleed * 2}px)`, height: `calc(100% + ${bleed * 2}px)` } : undefined} />;
}

/** The section's own piece of the meadow. */
export function Field(options: FieldOptions & { handle?: { current: { redraw(): void } | undefined } }) {
  const ref = useRef<HTMLCanvasElement>(null), latest = useRef(options);
  latest.current = options;
  useEffect(() => {
    const { light, shade, daisies } = latest.current;
    const made = mountField(ref.current!, { light, shade, daisies, paint: (c, view) => latest.current.paint?.(c, view) });
    if (latest.current.handle) latest.current.handle.current = made;
    return () => made.destroy();
  }, []);
  return <canvas ref={ref} className="field" aria-hidden="true" />;
}

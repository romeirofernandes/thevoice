import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
export function SmoothScroll() {
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | undefined;
    const setup = () => {
      lenis?.destroy();
      lenis = undefined;
      if (!preference.matches)
        lenis = new Lenis({
          autoRaf: true,
          lerp: 0.1,
          anchors: true,
          smoothWheel: true,
          allowNestedScroll: true,
          virtualScroll: () => {
            if (!lenis) return true;
            const limit = document.documentElement.scrollHeight - innerHeight;
            if (Math.abs(lenis.limit - limit) > 1) lenis.resize();
            if (Math.abs(lenis.animatedScroll - window.scrollY) > 2)
              lenis.scrollTo(window.scrollY, { immediate: true });
            return true;
          },
        });
    };
    const keyboard = () => lenis?.scrollTo(window.scrollY, { immediate: true });
    setup();
    preference.addEventListener("change", setup);
    window.addEventListener("keydown", keyboard);
    window.addEventListener("thevoice:motion-start", keyboard);
    return () => {
      lenis?.destroy();
      preference.removeEventListener("change", setup);
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("thevoice:motion-start", keyboard);
    };
  }, []);
  return null;
}

import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
export function SmoothScroll() {
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | undefined;
    let pendingTarget: MutationObserver | undefined;
    let disposed = false;
    const setup = () => {
      lenis?.destroy();
      lenis = undefined;
      if (!preference.matches)
        lenis = new Lenis({
          autoRaf: true,
          lerp: 0.1,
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
    const scrollToHash = () => {
      pendingTarget?.disconnect();
      if (!location.hash) return;
      let id: string;
      try {
        id = decodeURIComponent(location.hash.slice(1));
      } catch {
        return;
      }
      const move = () => {
        const target = document.getElementById(id);
        if (!target || disposed) return false;
        pendingTarget?.disconnect();
        if (lenis) {
          lenis.resize();
          lenis.scrollTo(window.scrollY, { immediate: true });
          lenis.scrollTo(target, { duration: 1.05 });
        } else target.scrollIntoView({ behavior: "instant", block: "start" });
        return true;
      };
      if (!move()) {
        // A cross-page hash can arrive before the lazy docs page has mounted.
        pendingTarget = new MutationObserver(move);
        pendingTarget.observe(document.getElementById("root")!, { childList: true, subtree: true });
      }
    };
    const anchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search || !url.hash) return;
      // One scroll owner: suppress the browser jump before starting Lenis.
      event.preventDefault();
      history.pushState(null, "", url.href);
      scrollToHash();
    };
    const keyboard = () => lenis?.scrollTo(window.scrollY, { immediate: true });
    setup();
    const initialHash = location.hash;
    void document.fonts.ready.then(() => {
      if (!disposed && initialHash && location.hash === initialHash) scrollToHash();
    });
    document.addEventListener("click", anchorClick);
    window.addEventListener("hashchange", scrollToHash);
    preference.addEventListener("change", setup);
    window.addEventListener("keydown", keyboard);
    window.addEventListener("thevoice:motion-start", keyboard);
    return () => {
      disposed = true;
      pendingTarget?.disconnect();
      lenis?.destroy();
      document.removeEventListener("click", anchorClick);
      window.removeEventListener("hashchange", scrollToHash);
      preference.removeEventListener("change", setup);
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("thevoice:motion-start", keyboard);
    };
  }, []);
  return null;
}

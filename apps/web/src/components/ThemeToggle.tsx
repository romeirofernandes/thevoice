import { useState, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Sun03Icon, Moon02Icon } from "@hugeicons/core-free-icons";
export function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme || "light",
  );
  const changing = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() !== "d" ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      e.preventDefault();
      button.current?.click();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (changing.current) return;
    const next = theme === "dark" ? "light" : "dark";
    const apply = () => {
      setTheme(next);
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("thevoice-theme", next);
      } catch {}
    };
    if (
      !document.startViewTransition ||
      matchMedia("(prefers-reduced-motion:reduce)").matches
    ) {
      apply();
      return;
    }
    changing.current = true;
    const transition = document.startViewTransition(() => flushSync(apply));
    void transition.ready.catch(() => {});
    void transition.finished
      .finally(() => {
        changing.current = false;
      })
      .catch(() => {});
  };
  return (
    <button
      ref={button}
      aria-keyshortcuts="D"
      title="Toggle theme (D)"
      className="theme-toggle icon-button"
      onClick={toggle}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
    >
      <HugeiconsIcon
        icon={theme === "dark" ? Sun03Icon : Moon02Icon}
        size={18}
      />
    </button>
  );
}

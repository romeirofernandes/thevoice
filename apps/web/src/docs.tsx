import { StrictMode, type ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { copySound } from "@/lib/sounds/copy";
import { Contents } from "./Contents.js";
import { DocsTalk } from "./DocsTalk.js";
import { DocsEnd, DocsMeadow } from "./Painted.js";
import { soundsOn } from "./Sounds.js";
import "./docs.css";

const show = (id: string, what: ReactNode) => {
  const place = document.getElementById(id)!,
    page = <StrictMode>{what}</StrictMode>;
  if (place.firstElementChild) hydrateRoot(place, page);
  else createRoot(place).render(page);
};
show("scene", <DocsMeadow />);
show("end", <DocsEnd />);
show("talk", <DocsTalk />);
show("side", <Contents sections={JSON.parse(document.getElementById("contents")!.textContent!)} />);

const said = document.body.appendChild(
  Object.assign(document.createElement("span"), { className: "quiet", role: "status" }),
);
const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
document.addEventListener("click", async event => {
  const button = (event.target as Element).closest?.(".copy");
  if (!button) return;
  const code = button.parentElement!.querySelector("code")!,
    swap = button.querySelector<HTMLElement>(".swap")!;
  try {
    await navigator.clipboard.writeText(code.textContent!);
    swap.dataset.on = "true";
    said.textContent = "Copied";
    if (soundsOn()) copySound.play({ volume: 0.55 });
  } catch {
    // Selected for them, so it's one shortcut away.
    getSelection()?.selectAllChildren(code);
    said.textContent = "Couldn’t copy, so the code is selected instead.";
  }
  clearTimeout(timers.get(button));
  timers.set(
    button,
    setTimeout(() => {
      swap.dataset.on = "false";
      said.textContent = "";
    }, 1800),
  );
});

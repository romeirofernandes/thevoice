import { StrictMode, type ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { copySound } from "@/lib/sounds/copy";
import { Contents } from "./Contents.js";
import { DocsMeadow } from "./Painted.js";
import { soundsOn } from "./Sounds.js";
import "./docs.css";

const show = (id: string, what: ReactNode) => { const place = document.getElementById(id)!, page = <StrictMode>{what}</StrictMode>; if (place.firstElementChild) hydrateRoot(place, page); else createRoot(place).render(page); };
show("scene", <DocsMeadow />);
show("side", <Contents sections={JSON.parse(document.getElementById("contents")!.textContent!)} />);

document.addEventListener("click", async event => {
  const button = (event.target as Element).closest?.(".copy");
  if (!button) return;
  try { await navigator.clipboard.writeText(button.parentElement!.querySelector("code")!.textContent!); button.textContent = "Copied"; if (soundsOn()) copySound.play({ volume: 0.55 }); } catch { button.textContent = "Select it instead"; }
  setTimeout(() => { button.textContent = "Copy"; }, 1800);
});

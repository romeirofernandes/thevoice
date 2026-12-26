import { useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useVoice, VoiceProvider, type RegisteredAction, type SiteMap } from "usethevoice";
import { object } from "zod";
import map from "../voice.map.json";
import { mountMeadow } from "./meadow.js";
import { Chores } from "./Chores.js";
import { Receipt } from "./Receipt.js";
import { Results } from "./Results.js";
import { Talk } from "./Talk.js";

export const command = "npx https://usethevoice.pages.dev/i init";
const github = "https://github.com/romeirofernandes/thevoice";

export function App() {
  const [awake, setAwake] = useState(false);
  const actions = useMemo<RegisteredAction[]>(() => [
    { id: "wake", name: "Wake the cat up", input: object({}), run: () => { setAwake(true); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); return "The cat opened its eyes"; } },
    { id: "sleep", name: "Let the cat sleep", input: object({}), run: () => { setAwake(false); return "The cat went back to sleep"; } },
  ], []);
  return <VoiceProvider map={map as SiteMap} actions={actions}><Page awake={awake} rest={() => setAwake(false)} /></VoiceProvider>;
}

function Page({ awake, rest }: { awake: boolean; rest: () => void }) {
  const hero = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting), { threshold: 0.2 });
    observer.observe(hero.current!);
    return () => observer.disconnect();
  }, []);
  // Nobody stays up for long.
  useEffect(() => { if (!awake) return; const timer = setTimeout(rest, 20_000); return () => clearTimeout(timer); }, [awake, rest]);
  return <>
    <header className="hero">
      <Meadow awake={awake} />
      <nav aria-label="Main"><a className="name" href="#top">the voice</a><a className="plain" href={github}>GitHub</a></nav>
      <div className="pitch" id="top">
        <h1>Clicking is a lot of&nbsp;work.</h1>
        <p>Add one command to your app. People say what they want, and it gets done.</p>
      </div>
      <div className="actions" ref={hero}><Command /><Talk open={!away} /></div>
    </header>
    <div className="dock" data-shown={away} inert={!away}><Talk open={away} /></div>
    <main>
      <section className="try" aria-labelledby="try-title">
        <Grass />
        <div className="words">
          <h2 id="try-title">Go on, ask it something</h2>
          <p>This page runs the real thing. It can see the cat's list, tick things off, add to it, and it asks before it removes anything.</p>
          <Prompts />
        </div>
        <Chores />
      </section>
      <section className="how" aria-labelledby="how-title">
        <div className="words">
          <h2 id="how-title">It reads less than you'd think</h2>
          <p>Sending the whole page to an AI is slow and expensive, and it gets lost. So it scores everything on the screen against the request, keeps what fits a small budget, does one thing, and looks again to see if it worked.</p>
        </div>
        <Receipt />
      </section>
      <Results />
      <section className="install" aria-labelledby="install-title">
        <div className="words">
          <h2 id="install-title">Put it in your app</h2>
          <p>Run this in a Vite or Next.js project. It lists every file it wants to change and waits for a yes.</p>
          <Command />
        </div>
        <dl>
          <div><dt>Your code stays home</dt><dd>A parser on your machine lists your screens and buttons in a file you can read. No AI ever sees the source.</dd></div>
          <div><dt>Your key, your limits</dt><dd>It runs on a free Groq key that never leaves your server, with caps per visitor and per day.</dd></div>
          <div><dt>It asks first</dt><dd>Deleting, sending, paying and changing access all need a yes. Text on a page can't give it orders.</dd></div>
          <div><dt>What it can't do</dt><dd>Upload files, drag things around, or press a button that isn't there. It tells you so.</dd></div>
        </dl>
      </section>
    </main>
    <footer>
      <p>Made by Romeiro. The meadow is by <a href="https://backdrops.fun">Palak Sharma</a>.</p>
      <p><a href={github}>GitHub</a><a href="/llms-full.txt">Guide for coding agents</a></p>
    </footer>
  </>;
}

function Meadow({ awake }: { awake: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountMeadow>>(undefined);
  const voice = useVoice();
  const busy = voice.state.status === "thinking" || voice.state.status === "acting" || voice.state.status === "approval" || voice.listening === "writing";
  useEffect(() => { const made = scene.current = mountMeadow(canvas.current!); made.listen(voice.level); return () => made.destroy(); }, [voice.level]);
  useEffect(() => scene.current?.set({ peek: busy ? 0.8 : 0, awake: awake ? 1 : 0 }), [busy, awake]);
  return <canvas ref={canvas} aria-hidden="true" />;
}

export function Command() {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copy = async () => {
    let next: "yes" | "no" = "yes";
    try { await navigator.clipboard.writeText(command); } catch { next = "no"; }
    setCopied(next); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(""), 1800);
  };
  return <button type="button" className="command" onClick={copy} aria-label={`Copy the install command: ${command}`}>
    <code>{command}</code>
    <span className="swap" data-on={copied === "yes"} aria-hidden="true"><HugeiconsIcon icon={Copy01Icon} size={18} /><HugeiconsIcon icon={Tick02Icon} size={18} /></span>
    <span className="quiet" role="status">{copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy. Select the text instead." : ""}</span>
  </button>;
}

function Prompts() {
  const voice = useVoice();
  const busy = ["thinking", "acting", "approval"].includes(voice.state.status);
  // Hidden from the assistant. These are for people, not things on the site.
  return <ul className="prompts" data-usethevoice="">{["What is this, no fluff?", "Add tuna to the list and tick off the nap", "Remove the bath", "Wake the cat up"].map(text => <li key={text}><button type="button" disabled={busy} onClick={() => voice.send(text)}>{text}</button></li>)}</ul>;
}

/** The meadow's edge, drawn once. */
function Grass() {
  const blades = useMemo(() => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let path = "M0 0H1600V14";
    for (let x = 1600; x > 0; x -= 5 + random() * 9) { const height = 16 + random() ** 2 * 44, lean = (random() - 0.5) * 18; path += `L${x.toFixed(1)} ${(8 + random() * 7).toFixed(1)}Q${(x - 3 + lean * 0.3).toFixed(1)} ${(height * 0.6).toFixed(1)} ${(x - 5 + lean).toFixed(1)} ${height.toFixed(1)}Q${(x - 6 + lean * 0.2).toFixed(1)} ${(height * 0.5).toFixed(1)} ${(x - 8).toFixed(1)} 10`; }
    return path + "L0 12Z";
  }, []);
  return <svg className="grass" viewBox="0 0 1600 62" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d={blades} /></svg>;
}

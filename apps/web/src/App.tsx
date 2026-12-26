import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useVoice, VoiceProvider, type RegisteredAction, type SiteMap } from "usethevoice";
import { object } from "zod";
import map from "../voice.map.json";
import { mountMeadow } from "./meadow.js";
import { Chores } from "./Chores.js";
import { Folders, Garden } from "./Garden.js";
import { Field, Painted } from "./Painted.js";
import { paw, wood } from "./props.js";
import { Reading } from "./Reading.js";
import { Results } from "./Results.js";
import { Sign } from "./Sign.js";
import { Talk } from "./Talk.js";

export const command = "npx https://usethevoice.pages.dev/i init", skill = "npx https://usethevoice.pages.dev/i skill";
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
  const last = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false), [end, setEnd] = useState(false);
  const { state, listening } = useVoice();
  // One note, wherever the button is. Requests also come from the signpost.
  const [open, setOpen] = useState(false), [text, setText] = useState(""), typing = useRef(false);
  const note = { open, setOpen, text, setText, typing };
  useEffect(() => { if (state.status !== "idle" || listening !== "off") setOpen(true); }, [state.status, listening, state.goal]);
  // Two rows of buttons on top of each other is one too many.
  const docked = away && !(end && state.status === "idle" && listening === "off");
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting), { threshold: 0.2 });
    const bottom = new IntersectionObserver(([entry]) => setEnd(entry.isIntersecting));
    const elsewhere = (event: FocusEvent) => { if (!(event.target as Element).closest(".note")) typing.current = false; };
    addEventListener("focusin", elsewhere);
    observer.observe(hero.current!); bottom.observe(last.current!);
    return () => { observer.disconnect(); bottom.disconnect(); removeEventListener("focusin", elsewhere); };
  }, []);
  // Nobody stays up for long.
  useEffect(() => { if (!awake) return; const timer = setTimeout(rest, 20_000); return () => clearTimeout(timer); }, [awake, rest]);
  return <>
    <header className="hero">
      <Meadow awake={awake} />
      <nav aria-label="Main"><a className="name" href="#top">the voice</a><span><a className="plain" href="/docs">Docs</a><a className="plain" href={github}>GitHub</a></span></nav>
      <div className="pitch" id="top">
        <h1>Clicking is a lot of&nbsp;work.</h1>
        <p>Add one command to your app. People say what they want, and it gets done.</p>
      </div>
      <div className="actions" ref={hero}><Command /><Talk here={!away} note={note} /></div>
    </header>
    <div className="dock" data-shown={docked} inert={!docked}><Talk here={docked} note={note} /></div>
    <main>
      <section className="try" aria-labelledby="try-title">
        <Field light={["#ffffff", "#ffe6b0"]} shade=".words" daisies={70} />
        <div className="words">
          <h2 id="try-title">Go on, ask it something</h2>
          <p>This page runs the real thing. It can see the cat's list, tick things off and add to it, and it asks before it removes anything.</p>
        </div>
        <Sign />
        <div className="board">
          <Painted bleed={18} paint={useCallback((c: CanvasRenderingContext2D, w: number, h: number) => board(c, w, h), [])} />
          <Chores />
          <Painted className="mud" paint={useCallback((c: CanvasRenderingContext2D, w: number, h: number) => { paw(c, w - 62, h - 118, 1.15, -0.5); paw(c, w - 34, h - 168, 1.1, -0.35); }, [])} />
        </div>
      </section>
      <section className="plant" aria-labelledby="plant-title">
        <Field light={["#ffe6b0", "#ffbd73"]} shade=".words" daisies={26} />
        <div className="words">
          <h2 id="plant-title">Plant it in your frontend</h2>
          <p>Run the command in the folder your website lives in, next to its <code>package.json</code>. Not the backend. If your repo holds a few projects, run it from the top and it finds the right one.</p>
          <p>It shows you the files below first, and touches nothing until you say yes.</p>
          <Command />
        </div>
        <Folders />
        <Garden />
      </section>
      <Reading />
      <Results />
      <section className="night" aria-labelledby="night-title">
        <Meadow awake={awake} night />
        <div className="hedge"><Field light={["#4d5f96", "#3c4c80"]} /></div>
        <div className="pitch">
          <h2 id="night-title">Put it in, then go lie&nbsp;down.</h2>
          <p>It's free, it's open source, and it runs on a free Groq key.</p>
        </div>
        <div className="actions" ref={last}><Command /><a className="talk-button docs" href="/docs">Read the docs</a></div>
      </section>
    </main>
    <footer>
      <Field light={["#2a3866", "#141f42"]} />
      <dl>
        <div><dt>Your code stays home</dt><dd>A parser on your machine lists your screens and buttons in a file you can read. No AI sees the source.</dd></div>
        <div><dt>Your key, your limits</dt><dd>The key never leaves your server, and there are caps for each visitor and each day.</dd></div>
        <div><dt>It asks first</dt><dd>Deleting, sending, paying and changing access all wait for a yes. Text on a page can't give it orders.</dd></div>
        <div><dt>What it can't do</dt><dd>Upload files, drag things around, or press a button that isn't there. It tells you so.</dd></div>
      </dl>
      <div className="agents"><p>Got a coding agent? This teaches it to set all of it up.</p><Command text={skill} what="skill" /></div>
      <div className="ends">
        <p>Made by Romeiro. The meadow is by <a href="https://backdrops.fun">Palak Sharma</a>.</p>
        <p><a href="/docs">Docs</a><a href={github}>GitHub</a><a href="/llms.txt">llms.txt</a></p>
      </div>
    </footer>
  </>;
}

/** The noticeboard the list is pinned to. */
function board(c: CanvasRenderingContext2D, w: number, h: number) {
  for (const x of [w * 0.12, w * 0.82]) { c.save(); c.translate(x, 16); wood(c, 34, h - 16, { seed: Math.round(x), upright: true }); c.restore(); }
  const body = h - 96, n = Math.max(4, Math.round(body / 82)), each = body / n;
  for (let i = 0; i < n; i++) { c.save(); c.translate(i % 2 ? 1 : 5, i * each); wood(c, w - 6, each + 5, { seed: i + 31, nails: [[w * 0.12 + 14, each / 2], [w * 0.82 + 14, each / 2]] }); c.restore(); }
}

function Meadow({ awake, night = false }: { awake: boolean; night?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountMeadow>>(undefined);
  const voice = useVoice();
  const busy = voice.state.status === "thinking" || voice.state.status === "acting" || voice.state.status === "approval" || voice.listening === "writing";
  useEffect(() => { const made = scene.current = mountMeadow(canvas.current!, { night }); made.listen(voice.level); return () => made.destroy(); }, [voice.level, night]);
  useEffect(() => scene.current?.set({ peek: busy ? 0.8 : 0, awake: awake ? 1 : 0 }), [busy, awake]);
  return <canvas ref={canvas} aria-hidden="true" />;
}

export function Command({ text = command, what = "install" }: { text?: string; what?: string }) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copy = async () => {
    let next: "yes" | "no" = "yes";
    try { await navigator.clipboard.writeText(text); } catch { next = "no"; }
    setCopied(next); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(""), 1800);
  };
  return <button type="button" className="command" onClick={copy} aria-label={`Copy the ${what} command: ${text}`}>
    <code>{text}</code>
    <span className="swap" data-on={copied === "yes"} aria-hidden="true"><HugeiconsIcon icon={Copy01Icon} size={18} /><HugeiconsIcon icon={Tick02Icon} size={18} /></span>
    <span className="quiet" role="status">{copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy. Select the text instead." : ""}</span>
  </button>;
}

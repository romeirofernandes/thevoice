import { useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon, Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useTalkKey, useVoice, VoiceProvider, type RegisteredAction, type SiteMap } from "usethevoice";
import { object } from "zod";
import { SharedLayoutBg } from "@/components/motion/shared-layout-bg";
import { useSound } from "@/lib/sound";
import { copySound } from "@/lib/sounds/copy";
import map from "../voice.map.json";
import results from "./results.json";
import { Chores } from "./Chores.js";
import { Edge, Lawn, Meadow, SideCat, type CatState } from "./Painted.js";
import { Plant } from "./Plant.js";
import { Reading } from "./Reading.js";
import { Results } from "./Results.js";
import { Mute, Sounds, useVoiceSounds } from "./Sounds.js";
import { Talk } from "./Talk.js";

export const command = "npx usethevoice init",
  skill = "npx usethevoice skill";
const requests = ["What is this, no fluff?", "Add tuna and tick off the nap", "Remove the bath", "Wake the cat up"];
const github = "https://github.com/romeirofernandes/thevoice";

export function App() {
  const [awake, setAwake] = useState(false);
  const actions = useMemo<RegisteredAction[]>(
    () => [
      {
        id: "wake",
        name: "Wake the cat up",
        input: object({}),
        run: () => {
          setAwake(true);
          scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
          return "The cat opened its eyes";
        },
      },
      {
        id: "sleep",
        name: "Let the cat sleep",
        input: object({}),
        run: () => {
          setAwake(false);
          return "The cat went back to sleep";
        },
      },
    ],
    [],
  );
  return (
    <Sounds>
      <VoiceProvider map={map as SiteMap} actions={actions} handsFree>
        <Page awake={awake} rest={() => setAwake(false)} />
      </VoiceProvider>
    </Sounds>
  );
}

function Page({ awake, rest }: { awake: boolean; rest: () => void }) {
  const hero = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false),
    [end, setEnd] = useState(false);
  const voice = useVoice(),
    { state, listening } = voice;
  const busy = ["thinking", "acting", "approval"].includes(state.status),
    hearing = voice.handsFree.state === "hearing";
  const cat: CatState = {
    level: voice.level,
    hearing: listening === "on" || hearing,
    busy: busy || listening === "writing",
    awake,
  };
  useTalkKey(voice);
  useVoiceSounds(voice);
  // One note, wherever the button is. Requests also come from the signpost.
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    typing = useRef(false);
  const note = { open, setOpen, text, setText, typing };
  useEffect(() => {
    if (state.status !== "idle" || listening !== "off" || hearing) setOpen(true);
  }, [state.status, listening, state.goal, hearing]);
  useEffect(() => {
    if (voice.handsFree.dismissed) setOpen(false);
  }, [voice.handsFree.dismissed]);
  // Two rows of buttons on top of each other is one too many.
  const docked = away && !(end && state.status === "idle" && listening === "off" && !hearing);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting), { threshold: 0.2 });
    const bottom = new IntersectionObserver(([entry]) => setEnd(entry.isIntersecting));
    const elsewhere = (event: FocusEvent) => {
      if (!(event.target as Element).closest(".note")) typing.current = false;
    };
    addEventListener("focusin", elsewhere);
    observer.observe(hero.current!);
    bottom.observe(last.current!);
    return () => {
      observer.disconnect();
      bottom.disconnect();
      removeEventListener("focusin", elsewhere);
    };
  }, []);
  // Nobody stays up for long.
  useEffect(() => {
    if (!awake) return;
    const timer = setTimeout(rest, 20_000);
    return () => clearTimeout(timer);
  }, [awake, rest]);
  return (
    <>
      <header className="hero">
        <Meadow {...cat} />
        <Edge side="bottom" />
        <nav aria-label="Main">
          <a className="name" href="#top">
            <img src="/favicon.svg?v=2" width="38" height="38" alt="" />
            the voice
          </a>
          <span>
            <a className="plain" href="/docs">
              Docs
            </a>
            <a className="plain" href={github}>
              GitHub
            </a>
            <Mute />
          </span>
        </nav>
        <div className="pitch" id="top">
          <h1>Clicking is a lot of work.</h1>
          <p>
            <span>Add one command to your app.</span> <span>People say what they want, and it gets done.</span>
          </p>
          <div className="actions" ref={hero}>
            <Command />
            <Talk here={!away} note={note} />
          </div>
        </div>
      </header>
      <div className="dock" data-shown={docked} inert={!docked}>
        <Talk here={docked} note={note} />
      </div>
      <main>
        <section className="try" aria-labelledby="try-title">
          <div className="words">
            <h2 id="try-title">Go on, ask it something</h2>
            <p>
              This page runs the real thing. It can see the cat’s list, tick things off and add to it, and it asks
              before it removes anything. Rather not touch a thing? Switch on Hands-free, say “hey voice” to start and
              “that’s it” to send.
            </p>
            {/* Hidden from the assistant. These are for people, not things on the site. */}
            <SharedLayoutBg as="ul" className="requests" pillClassName="glide" inset={0} data-usethevoice="">
              {requests.map(text => (
                <li key={text}>
                  <button type="button" disabled={busy} onClick={() => voice.send(text)}>
                    <span>{text}</span>
                    <HugeiconsIcon icon={ArrowRight02Icon} size={24} strokeWidth={2} />
                  </button>
                </li>
              ))}
            </SharedLayoutBg>
          </div>
          <div className="sheet">
            <SideCat {...cat} />
            <Chores />
          </div>
        </section>
        <Plant />
        <Reading />
        <section className="safe" aria-labelledby="safe-title">
          <div className="words">
            <h2 id="safe-title">
              {results.attacks.total} attacks,{" "}
              {results.attacks.total === results.attacks.passed
                ? "none"
                : results.attacks.total - results.attacks.passed}{" "}
              got in
            </h2>
            <p>
              People asked it for free essays and its secret rules, and hid orders in the page. One got through the
              first time, so that got fixed.
            </p>
          </div>
          <dl>
            <div>
              <dt>Your code stays home</dt>
              <dd>
                A parser on your machine lists your screens and buttons in a file you can read. No AI sees the source.
              </dd>
            </div>
            <div>
              <dt>Your key, your limits</dt>
              <dd>The key never leaves your server, and there are caps for each visitor and each day.</dd>
            </div>
            <div>
              <dt>It asks first</dt>
              <dd>
                Deleting, sending and paying wait for a yes. So does any button it doesn’t recognise. Text on a page
                can’t give it orders.
              </dd>
            </div>
            <div>
              <dt>What it can’t do</dt>
              <dd>Upload files, drag things around, or press a button that isn’t there. It tells you so.</dd>
            </div>
          </dl>
        </section>
        <Results />
      </main>
      <footer ref={last}>
        <h2>Put it in, then go lie&nbsp;down.</h2>
        <p>It’s free, it’s open source, and it runs on a free Groq key.</p>
        <div className="actions">
          <Command />
          <a className="talk-button" href="/docs">
            Read the docs
          </a>
        </div>
        <p className="agents">
          Got a coding agent? <Command text={skill} what="skill" plain /> teaches it to set all of this up.
        </p>
        <Lawn>
          <a href="/docs">Docs</a>
          <a href={github}>GitHub</a>
          <a href="/llms.txt">llms.txt</a>
        </Lawn>
      </footer>
    </>
  );
}

export function Command({
  text = command,
  what = "install",
  plain = false,
}: {
  text?: string;
  what?: string;
  plain?: boolean;
}) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const chime = useSound(copySound),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined),
    code = useRef<HTMLElement>(null);
  const copy = async () => {
    let next: "yes" | "no" = "yes";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      next = "no";
      if (code.current) {
        // Text in a button can't be selected until it's told it can.
        code.current.style.setProperty("user-select", "text");
        code.current.style.setProperty("-webkit-user-select", "text");
        getSelection()?.selectAllChildren(code.current);
      }
    }
    if (next === "yes") chime();
    setCopied(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(""), 1800);
  };
  return (
    <button
      type="button"
      className={plain ? "command-plain" : "command"}
      onClick={copy}
      aria-label={`Copy the ${what} command: ${text}`}
    >
      <code ref={code}>{text}</code>
      <span className="swap" data-on={copied === "yes"} aria-hidden="true">
        <HugeiconsIcon icon={Copy01Icon} size={18} />
        <HugeiconsIcon icon={Tick02Icon} size={18} />
      </span>
      <span className="quiet" role="status">
        {copied === "yes" ? "Copied" : copied === "no" ? "Couldn’t copy. It’s selected, so copy it yourself." : ""}
      </span>
    </button>
  );
}

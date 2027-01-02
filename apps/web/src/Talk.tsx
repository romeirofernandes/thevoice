import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, ArrowUp02Icon, Cancel01Icon, Mic01Icon, StopIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useTalkKey, useVoice, Wave } from "usethevoice";
import { useVoiceSounds } from "./Sounds.js";

/** The talk button, and the note that opens out of it. One in the hero, one that follows you down the page. */
export interface Note {
  open: boolean;
  setOpen: (open: boolean) => void;
  text: string;
  setText: (text: string) => void;
  typing: { current: boolean };
}
/** One note, wherever the button is, so it's the same one after the buttons swap. Call it once per page. */
export function useNote() {
  const voice = useVoice(),
    { state, listening, handsFree } = voice,
    hearing = handsFree.state === "hearing";
  useTalkKey(voice);
  useVoiceSounds(voice);
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    typing = useRef(false);
  useEffect(() => {
    if (state.status !== "idle" || listening !== "off" || hearing) setOpen(true);
  }, [state.status, listening, state.goal, hearing]);
  useEffect(() => {
    if (handsFree.dismissed) setOpen(false);
  }, [handsFree.dismissed]);
  useEffect(() => {
    const elsewhere = (event: FocusEvent) => {
      if (!(event.target as Element).closest(".note")) typing.current = false;
    };
    addEventListener("focusin", elsewhere);
    return () => removeEventListener("focusin", elsewhere);
  }, []);
  const note: Note = { open, setOpen, text, setText, typing };
  return { note, resting: state.status === "idle" && listening === "off" && !hearing };
}
/** The button that stays at the bottom of the window. */
export function Dock({ shown, note }: { shown: boolean; note: Note }) {
  return (
    <div className="dock" data-shown={shown} inert={!shown}>
      <Talk here={shown} note={note} />
    </div>
  );
}
export function Talk({ here, note: { open, setOpen, text, setText, typing } }: { here: boolean; note: Note }) {
  const voice = useVoice();
  const { state, listening, problem, handsFree } = voice;
  const hearing = handsFree.state === "hearing";
  const field = useRef<HTMLInputElement>(null),
    button = useRef<HTMLButtonElement>(null),
    id = useId();
  const busy = state.status === "thinking" || state.status === "acting";
  const mode = listening === "on" ? "listening" : listening !== "off" || busy ? "working" : "ready";
  const shown = here && open;
  // Scrolling swaps one note for the other. Whoever was typing keeps typing.
  useEffect(() => {
    if (shown && typing.current) field.current?.focus({ preventScroll: true });
  }, [shown, typing]);
  useEffect(() => {
    if (!shown) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current();
    };
    addEventListener("keydown", escape);
    return () => removeEventListener("keydown", escape);
  }, [shown]);
  const press = () => {
    if (mode === "listening") return voice.talk();
    if (mode === "working") return voice.cancel();
    setOpen(true);
    voice.talk();
  };
  const close = () => {
    voice.cancel();
    setOpen(false);
    typing.current = false;
    button.current?.focus({ preventScroll: true });
  };
  const latest = useRef(close);
  latest.current = close;
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    voice.send(text);
    setText("");
  };
  const steps = state.steps.filter(step => step.action.operation !== "look_up").slice(-4);
  const message =
    (hearing && `I’m all ears. Take your time, and say “${handsFree.end}” to send it.`) ||
    (handsFree.state === "preparing" &&
      "Getting hands-free ready. If your browser asks to download something, let it. It only does that once.") ||
    problem ||
    (listening === "starting"
      ? "Allow the microphone, or type below."
      : listening === "on"
        ? voice.holding
          ? "I’m all ears. Let go when you’re done."
          : "I’m all ears. Press again when you’re done."
        : listening === "writing"
          ? "Working out what you said…"
          : state.message ||
            (handsFree.state === "waiting" &&
              `Say “${handsFree.start}”, then what you want, then “${handsFree.end}”.`)) ||
    "Ask what this is, or tell it what to do.";
  const fresh = message === "Ask what this is, or tell it what to do.";
  return (
    <div className="talk" data-usethevoice="">
      <section id={id} className="note" data-open={shown} inert={!shown} aria-label="Assistant">
        <button type="button" className="close" aria-label="Close" onClick={close}>
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>
        {hearing
          ? handsFree.heard && <p className="asked">{handsFree.heard}</p>
          : state.goal && listening === "off" && <p className="asked">{state.goal}</p>}
        {steps.length > 0 && listening === "off" && !hearing && (
          <ol>
            {steps.map((step, i) => (
              <li key={`${state.steps.length}-${i}`} data-status={step.status}>
                <HugeiconsIcon icon={step.status === "worked" ? Tick02Icon : Alert02Icon} size={15} />
                <span>{step.label}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="answer" role={shown ? "status" : undefined} data-busy={busy || listening === "writing"}>
          {message}
        </p>
        {fresh && (
          <p className="tip">
            Hold <Key /> to talk and let go to send. Or tap it to start, and again to stop.
          </p>
        )}
        {state.status === "approval" && (
          <div className="choice">
            <button type="button" onClick={voice.approve}>
              Yes, do it
            </button>
            <button type="button" onClick={voice.decline}>
              No
            </button>
          </div>
        )}
        <form onSubmit={send}>
          <input
            ref={field}
            value={text}
            onFocus={() => {
              typing.current = true;
            }}
            onChange={event => setText(event.target.value)}
            aria-label="Ask or tell it what to do"
            placeholder={state.result === "asked" ? "Your answer" : "Or type it"}
            maxLength={1000}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button type="submit" aria-label="Send" disabled={!text.trim()}>
            <HugeiconsIcon icon={ArrowUp02Icon} size={18} />
          </button>
        </form>
        {handsFree.state !== "unsupported" && (
          <div className="hands">
            <button
              type="button"
              role="switch"
              aria-checked={handsFree.state !== "off"}
              aria-describedby={`${id}-hands`}
              onClick={() => handsFree.turn(handsFree.state === "off")}
            >
              Hands-free
              <i aria-hidden="true" />
            </button>
            <p id={`${id}-hands`}>
              Say <b>“{handsFree.start}”</b> to start and <b>“{handsFree.end}”</b> to send.{" "}
              {handsFree.state === "off"
                ? "The microphone stays on, but what it hears stays on this device until you send it."
                : "“Never mind” stops it."}
            </p>
          </div>
        )}
      </section>
      <button
        ref={button}
        type="button"
        className="talk-button"
        data-mode={mode}
        aria-expanded={shown}
        aria-controls={id}
        onClick={press}
        aria-label={mode === "listening" ? "Send what I said" : mode === "working" ? "Stop" : "Talk to this page"}
      >
        <span className="labels" aria-hidden="true">
          <span data-on={mode === "ready"}>
            <HugeiconsIcon icon={Mic01Icon} size={19} />
            Talk to this page
            <Key />
          </span>
          <span data-on={mode === "listening"}>
            <Wave level={voice.level} bars={19} />
          </span>
          <span data-on={mode === "working"}>
            <HugeiconsIcon icon={StopIcon} size={18} />
            Stop
          </span>
        </span>
      </button>
    </div>
  );
}

/** A Mac calls it something else. Both take up the room, so nothing moves when it finds out. */
function Key() {
  const mac = useSyncExternalStore(
    () => () => {},
    () => /Mac/.test(navigator.platform),
    () => false,
  );
  return (
    <kbd data-mac={mac}>
      <span>Alt V</span>
      <span>Option V</span>
    </kbd>
  );
}

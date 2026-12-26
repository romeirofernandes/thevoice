import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, ArrowUp02Icon, Cancel01Icon, Mic01Icon, StopIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useVoice, Wave } from "usethevoice";

/** The talk button, and the note that opens out of it. One in the hero, one that follows you down the page. */
export function Talk({ open: here }: { open: boolean }) {
  const voice = useVoice();
  const { state, listening, problem } = voice;
  const [open, setOpen] = useState(false), [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null), button = useRef<HTMLButtonElement>(null), id = useId();
  const busy = state.status === "thinking" || state.status === "acting";
  const mode = listening === "on" ? "listening" : listening !== "off" || busy ? "working" : "ready";
  // Requests also come from the suggestions on the page.
  useEffect(() => { if (state.status !== "idle" || listening !== "off") setOpen(true); }, [state.status, listening, state.goal]);
  const shown = here && open;
  const press = () => {
    if (mode === "listening") return voice.talk();
    if (mode === "working") return voice.cancel();
    setOpen(true); voice.talk();
  };
  const close = () => { voice.cancel(); setOpen(false); button.current?.focus({ preventScroll: true }); };
  const send = (event: FormEvent) => { event.preventDefault(); if (!text.trim()) return; voice.send(text); setText(""); };
  const steps = state.steps.filter(step => step.action.operation !== "look_up").slice(-4);
  const message = problem || (listening === "starting" ? "Allow the microphone, or type below." : listening === "on" ? "I'm all ears. Pause when you're done." : listening === "writing" ? "Working out what you said…" : state.message) || "Ask what this is, or tell it what to do.";
  return <div className="talk" data-usethevoice="">
    <section id={id} className="note" data-open={shown} inert={!shown} aria-label="Assistant" onKeyDown={event => { if (event.key === "Escape") close(); }}>
      <button type="button" className="close" aria-label="Close" onClick={close}><HugeiconsIcon icon={Cancel01Icon} size={18} /></button>
      {state.goal && listening === "off" && <p className="asked">{state.goal}</p>}
      {steps.length > 0 && listening === "off" && <ol>{steps.map((step, i) => <li key={`${state.steps.length}-${i}`} data-status={step.status}><HugeiconsIcon icon={step.status === "worked" ? Tick02Icon : Alert02Icon} size={15} /><span>{step.label}</span></li>)}</ol>}
      <p className="answer" role={shown ? "status" : undefined} data-busy={busy || listening === "writing"}>{message}</p>
      {state.status === "approval" && <div className="choice"><button type="button" onClick={voice.approve}>Yes, do it</button><button type="button" onClick={voice.decline}>No</button></div>}
      <form onSubmit={send}><input ref={field} value={text} onChange={event => setText(event.target.value)} aria-label="Ask or tell it what to do" placeholder={state.result === "asked" ? "Your answer" : "Or type it"} maxLength={1000} autoComplete="off" enterKeyHint="send" /><button type="submit" aria-label="Send" disabled={!text.trim()}><HugeiconsIcon icon={ArrowUp02Icon} size={18} /></button></form>
    </section>
    <button ref={button} type="button" className="talk-button" data-mode={mode} aria-expanded={shown} aria-controls={id} onClick={press} aria-label={mode === "listening" ? "Send what I said" : mode === "working" ? "Stop" : "Talk to this page"}>
      <span className="labels" aria-hidden="true">
        <span data-on={mode === "ready"}><HugeiconsIcon icon={Mic01Icon} size={19} />Talk to this page</span>
        <span data-on={mode === "listening"}><Wave level={voice.level} bars={19} /></span>
        <span data-on={mode === "working"}><HugeiconsIcon icon={StopIcon} size={18} />Stop</span>
      </span>
    </button>
  </div>;
}

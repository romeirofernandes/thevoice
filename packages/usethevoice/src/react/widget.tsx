import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, ArrowUp02Icon, Cancel01Icon, Mic01Icon, StopIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useTalkKey, useVoiceAgent, type VoiceConfig, type VoiceControls } from "./hook.js";
import { matchHost } from "./theme.js";

export interface VoiceProps extends VoiceConfig {
  position?: "bottom-right" | "bottom-left";
  /** The letter that goes with Alt. Tap it to start and stop, or hold it to talk. false turns it off. */
  shortcut?: string | false;
  label?: string;
}
export function Voice({
  position = "bottom-right",
  shortcut = "v",
  label = "Ask or do anything here",
  ...config
}: VoiceProps) {
  const voice = useVoiceAgent(config);
  const [place, setPlace] = useState<HTMLElement>();
  useEffect(() => {
    // A wrapper outside the app: events stop here, so an open dialog in the app doesn't close or grab focus.
    const element = document.createElement("div");
    element.setAttribute("data-usethevoice", "");
    // Dialog libraries hide everything else from screen readers, except live regions.
    element.setAttribute("aria-live", "off");
    const inner = element.appendChild(document.createElement("div"));
    document.body.append(element);
    const stop = (event: Event) => event.stopPropagation();
    const kinds = ["pointerdown", "mousedown", "touchstart", "focusin", "keydown", "wheel", "touchmove"];
    kinds.forEach(kind => element.addEventListener(kind, stop));
    const keepFocus = (event: FocusEvent) => {
      if (
        event.relatedTarget instanceof Node &&
        element.contains(event.relatedTarget) &&
        document.querySelector("[role=dialog],[role=alertdialog]")
      )
        event.stopImmediatePropagation();
    };
    window.addEventListener("focusout", keepFocus, true);
    const unmatch = matchHost(element);
    setPlace(inner);
    return () => {
      unmatch();
      window.removeEventListener("focusout", keepFocus, true);
      element.remove();
    };
  }, []);
  return place
    ? createPortal(<Panel voice={voice} position={position} shortcut={shortcut} label={label} />, place)
    : null;
}

function Panel({
  voice,
  position,
  shortcut,
  label,
}: {
  voice: VoiceControls;
  position: string;
  shortcut: string | false;
  label: string;
}) {
  const { state, listening, problem, handsFree } = voice;
  const hearing = handsFree.state === "hearing",
    hint = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null),
    launcher = useRef<HTMLButtonElement>(null);
  const busy = state.status === "thinking" || state.status === "acting";
  const panel = useRef<HTMLElement>(null);
  useTalkKey(voice, shortcut);
  // React 18 drops the inert property, so it's set by hand.
  useEffect(() => {
    panel.current?.toggleAttribute("inert", !open);
    launcher.current?.toggleAttribute("inert", open);
  }, [open]);
  useEffect(() => {
    if (state.status !== "idle" || listening !== "off" || hearing) setOpen(true);
  }, [state.status, listening, hearing]);
  useEffect(() => {
    if (handsFree.dismissed) setOpen(false);
  }, [handsFree.dismissed]);
  const show = () => {
    setOpen(true);
    requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
  };
  const hide = () => {
    voice.cancel();
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    voice.send(text);
    setText("");
  };
  const steps = state.steps.filter(step => step.action.operation !== "look_up");
  const message = hearing
    ? `Listening. Take your time, and say “${handsFree.end}” to send it.`
    : handsFree.state === "preparing"
      ? "Getting hands-free ready. If your browser asks to download something, let it. It only does that once."
      : problem ||
        (listening === "starting"
          ? "Allow the microphone…"
          : listening === "on"
            ? voice.holding
              ? "Listening. Let go when you're done."
              : "Listening. Press again when you're done."
            : listening === "writing"
              ? "Writing down what you said…"
              : state.message ||
                (handsFree.state === "waiting" &&
                  `Say “${handsFree.start}”, then what you want, then “${handsFree.end}”.`));
  return (
    <div className={`utv utv-${position}`}>
      <section
        ref={panel}
        className="utv-panel"
        data-open={open}
        aria-label="Assistant"
        onKeyDown={event => {
          if (event.key === "Escape") hide();
        }}
      >
        <header>
          <p>{hearing ? handsFree.heard || "Go on…" : state.goal && listening === "off" ? state.goal : label}</p>
          <button type="button" className="utv-icon" aria-label="Close" onClick={hide}>
            <HugeiconsIcon icon={Cancel01Icon} size={18} />
          </button>
        </header>
        {steps.length > 0 && listening === "off" && !hearing && (
          <ol className="utv-steps">
            {steps.slice(-5).map((step, index) => (
              <li key={`${steps.length - Math.min(5, steps.length) + index}`} data-status={step.status}>
                <HugeiconsIcon icon={step.status === "worked" ? Tick02Icon : Alert02Icon} size={15} />
                <span>
                  {step.label}
                  {step.status === "worked"
                    ? ""
                    : step.status === "unsure"
                      ? ". Not sure it worked"
                      : step.status === "declined"
                        ? ". Skipped"
                        : ". Didn't work"}
                </span>
              </li>
            ))}
          </ol>
        )}
        <p
          className="utv-message"
          role="status"
          data-busy={busy || listening === "writing"}
          data-error={!!problem || state.status === "error"}
        >
          {message ||
            (shortcut
              ? `Type below, or hold Alt+${shortcut.toUpperCase()} and speak.`
              : "Type below, or press the microphone and speak.")}
        </p>
        {state.sources.length > 0 && listening === "off" && !hearing && (
          <p className="utv-sources">From: {state.sources.map(source => source.label).join(", ")}</p>
        )}
        {state.status === "approval" && (
          <div className="utv-approve">
            <button type="button" onClick={voice.approve}>
              Yes, go ahead
            </button>
            <button type="button" onClick={voice.decline}>
              No
            </button>
            {handsFree.state === "waiting" && <p>or say yes or no</p>}
          </div>
        )}
        <form onSubmit={submit}>
          <input
            ref={field}
            value={text}
            onChange={event => setText(event.target.value)}
            aria-label="Ask or tell it what to do"
            placeholder={state.result === "asked" ? "Your answer" : "What is this? Add a contact…"}
            maxLength={1000}
            autoComplete="off"
            enterKeyHint="send"
          />
          {busy ? (
            <button type="button" className="utv-round" aria-label="Stop" onClick={voice.cancel}>
              <HugeiconsIcon icon={StopIcon} size={18} />
            </button>
          ) : text.trim() ? (
            <button type="submit" className="utv-round" aria-label="Send">
              <HugeiconsIcon icon={ArrowUp02Icon} size={18} />
            </button>
          ) : (
            <button
              type="button"
              className="utv-round"
              data-on={listening === "on"}
              disabled={listening === "writing" || listening === "starting"}
              aria-label={listening === "on" ? "Send what I said" : "Speak"}
              onClick={voice.talk}
            >
              {listening === "on" ? <Wave level={voice.level} /> : <HugeiconsIcon icon={Mic01Icon} size={18} />}
            </button>
          )}
        </form>
        {handsFree.state !== "unsupported" && (
          <div className="utv-hands">
            <button
              type="button"
              role="switch"
              aria-checked={handsFree.state !== "off"}
              aria-describedby={hint}
              onClick={() => handsFree.turn(handsFree.state === "off")}
            >
              Hands-free
              <i aria-hidden="true" />
            </button>
            <p id={hint}>
              Say <b>“{handsFree.start}”</b> to start and <b>“{handsFree.end}”</b> to send.{" "}
              {handsFree.state === "off"
                ? "The microphone stays on, but what it hears stays on this device until you send it."
                : "“Never mind” stops it."}
            </p>
          </div>
        )}
      </section>
      <button
        ref={launcher}
        type="button"
        className="utv-launch"
        data-open={open}
        data-ears={!["off", "unsupported"].includes(handsFree.state)}
        aria-label={label}
        onClick={show}
      >
        <HugeiconsIcon icon={Mic01Icon} size={22} />
      </button>
    </div>
  );
}
/** Bars that follow the voice without re-rendering React. */
export function Wave({ level, bars = 4 }: { level: { current: number }; bars?: number }) {
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0,
      smooth = 0;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (now: number) => {
      smooth += (level.current - smooth) * 0.35;
      [...element.current!.children].forEach((bar, i) => {
        (bar as HTMLElement).style.transform =
          `scaleY(${0.2 + smooth * (still ? 0.6 : 0.45 + 0.35 * Math.sin(now / 90 + i * 1.7))})`;
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [level]);
  return (
    <span className="utv-wave" ref={element} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

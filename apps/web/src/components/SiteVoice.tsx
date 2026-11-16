import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { VoiceProvider, browserHost, useVoice } from "@thevoice/react";
import { httpPlanner } from "@thevoice/core";
import { Icon } from "../App";
import { Checkbox } from "./motion/checkbox";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
  CollapsibleIndicator,
} from "./motion/collapsible";
import SpeakingWaveform from "./SpeakingWaveform";
import "./site-voice.css";

const OpenVoice = createContext<
  (event?: { currentTarget: EventTarget | null }) => void
>(() => {});
export const useOpenVoice = () => useContext(OpenVoice);
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

function useLiveCaptions(recording: boolean, enabled: boolean) {
  const [text, setText] = useState("");
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const browser = window as SpeechWindow;
    const Recognizer =
      browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    setAvailable(!!Recognizer);
    if (!recording || !enabled || !Recognizer) return;
    setText("");
    const recognizer = new Recognizer();
    recognizer.lang = "en-US";
    recognizer.continuous = true;
    recognizer.interimResults = true;
    recognizer.onresult = (event) =>
      setText(
        Array.from(event.results, (result) => result[0]?.transcript ?? "").join(
          " ",
        ),
      );
    recognizer.onerror = () => setAvailable(false);
    // The recorder and final provider transcript remain independent of preview captions.
    try {
      recognizer.start();
    } catch {
      setAvailable(false);
    }
    return () => {
      recognizer.onresult = null;
      recognizer.onerror = null;
      recognizer.onend = null;
      recognizer.abort();
    };
  }, [recording, enabled]);
  return { text, available };
}

function SiteVoiceRuntime({ children }: { children: ReactNode }) {
  const voice = useVoice();
  const [open, setOpen] = useState(false);
  const [overHero, setOverHero] = useState(!!document.querySelector(".hero"));
  useEffect(() => {
    const check = () => {
      const hero =
        document.querySelector(".experience-hero") ??
        document.querySelector(".hero-scroll");
      setOverHero(!!hero && hero.getBoundingClientRect().bottom > 100);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);
  const [provider, setProvider] = useState("loading");
  const [request, setRequest] = useState("");
  const [captions, setCaptions] = useState(false);
  const panelId = useId();
  const inputId = useId();
  const mic = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const reduced = useReducedMotion();
  const recording = voice.audioStatus === "listening";
  const audioBusy = ["loading", "transcribing"].includes(voice.audioStatus);
  const busy = ["planning", "executing", "approval"].includes(
    voice.state.status,
  );
  const preview = useLiveCaptions(recording, captions);
  const lastRequest = [...voice.state.history]
    .reverse()
    .find((turn) => turn.role === "user")?.content;
  const close = () => {
    voice.stop();
    voice.cancel();
    setOpen(false);
    returnFocus.current?.focus({ preventScroll: true });
  };
  const show = (event?: { currentTarget: EventTarget | null }) => {
    returnFocus.current =
      event?.currentTarget instanceof HTMLElement
        ? event.currentTarget
        : (document.activeElement as HTMLElement);
    setOpen(true);
    if (
      !open &&
      provider !== "loading" &&
      provider !== "sandbox" &&
      provider !== "unavailable" &&
      !busy &&
      voice.audioStatus === "off"
    )
      void voice.toggleRecording();
  };
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/config", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Unavailable");
        return response.json();
      })
      .then((config) => setProvider(config.provider))
      .catch(() => {
        if (!controller.signal.aborted) setProvider("unavailable");
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (open) mic.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);
  const send = (text: string) => {
    if (
      !text.trim() ||
      busy ||
      recording ||
      audioBusy ||
      ["loading", "unavailable"].includes(provider)
    )
      return;
    setRequest("");
    void voice.submit(text);
  };
  return (
    <OpenVoice.Provider value={show}>
      {children}
      <div className="site-voice" data-thevoice="">
        {!open && !overHero && (
          <button
            className="voice-launcher"
            onClick={show}
            aria-expanded={false}
            aria-controls={panelId}
          >
            <Icon name="mic" /> Speak now
          </button>
        )}
        <AnimatePresence>
          {open && (
            <motion.section
              id={panelId}
              role="dialog"
              aria-modal="false"
              aria-label="Control this page with your voice"
              className="site-voice-panel"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{
                duration: reduced ? 0 : 0.2,
                ease: [0.22, 1, 0.36, 1],
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  close();
                }
              }}
            >
              <header className="site-voice-header">
                <div>
                  <strong>the voice.</strong>
                  <span>Try it on this page</span>
                </div>
                <button aria-label="Close voice controls" onClick={close}>
                  ×
                </button>
              </header>
              <div className="site-voice-content" data-lenis-prevent="">
                <p className="site-voice-intro">
                  Tell this page where to go. Scroll, find something, or open
                  the docs.
                </p>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    send(request);
                  }}
                >
                  <div className="site-speech-input">
                    <label className="sr-only" htmlFor={inputId}>
                      Your page request
                    </label>
                    <textarea
                      id={inputId}
                      rows={2}
                      value={request}
                      onChange={(event) => setRequest(event.target.value)}
                      placeholder={
                        recording ? "" : "Say something, or type it here…"
                      }
                      readOnly={recording || audioBusy}
                      disabled={busy}
                      maxLength={4000}
                    />
                    {recording && (
                      <div className="site-waveform">
                        <SpeakingWaveform level={voice.level} />
                      </div>
                    )}
                    <div className="site-input-actions">
                      <span>
                        {recording
                          ? "Listening…"
                          : audioBusy
                            ? "Working on your speech…"
                            : "Your words. This page."}
                      </span>
                      <button
                        ref={mic}
                        type="button"
                        className={`unified-mic ${recording ? "is-recording" : ""}`}
                        aria-label={
                          recording
                            ? "Finish page recording"
                            : "Start page recording"
                        }
                        aria-pressed={recording}
                        disabled={
                          audioBusy ||
                          (busy && voice.state.status !== "approval") ||
                          ["loading", "sandbox", "unavailable"].includes(
                            provider,
                          )
                        }
                        onClick={() => void voice.toggleRecording()}
                      >
                        <Icon name={recording ? "stop" : "mic"} size={20} />
                      </button>
                    </div>
                  </div>
                  {recording && (
                    <p className="live-captions" aria-live="polite">
                      {preview.text ||
                        (captions && preview.available
                          ? "Your words will appear here as you speak."
                          : "Audio is recording. Your transcript appears when you finish.")}
                    </p>
                  )}
                  <button
                    className="site-send"
                    disabled={
                      busy ||
                      recording ||
                      audioBusy ||
                      !request.trim() ||
                      ["loading", "unavailable"].includes(provider)
                    }
                  >
                    Send request <Icon name="right" size={16} />
                  </button>
                </form>
                {preview.available && (
                  <Collapsible className="caption-settings">
                    <CollapsibleTrigger>
                      Live captions
                      <CollapsibleIndicator />
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <Checkbox
                        checked={captions}
                        onCheckedChange={setCaptions}
                        label="Preview my words while speaking"
                        description="Uses your browser’s speech service, which may process audio online. Final commands use your configured provider."
                      />
                    </CollapsibleContent>
                  </Collapsible>
                )}
                {lastRequest && (
                  <p className="site-voice-transcript">
                    <span>You said</span>
                    {lastRequest}
                  </p>
                )}
                <p
                  className="site-voice-status"
                  role="status"
                  aria-live="polite"
                >
                  {voice.audioError ||
                    (voice.state.status !== "idle"
                      ? voice.state.message
                      : provider === "loading"
                        ? "Connecting to voice controls…"
                        : provider === "sandbox"
                          ? "Try a suggestion below. Microphone input needs a configured provider."
                          : provider === "unavailable"
                            ? "The voice backend is unavailable. Start npm run dev and try again."
                            : "Press the microphone, speak, then press it again to finish.")}
                </p>
                {voice.state.status === "approval" && (
                  <div className="site-voice-approval">
                    <p>Review these actions before continuing:</p>
                    <ol>
                      {voice.state.plan?.steps.map((step) => (
                        <li key={step.id}>
                          {step.operation}: {step.target}
                        </li>
                      ))}
                    </ol>
                    <button onClick={() => void voice.controller.approve()}>
                      Approve plan
                    </button>
                    <button onClick={voice.cancel}>Cancel</button>
                  </div>
                )}
                {voice.state.results.length > 0 && (
                  <ul className="site-voice-results">
                    {voice.state.results.map((result) => (
                      <li key={result.step.id}>
                        {result.status === "completed" ? "✓" : "·"}{" "}
                        {result.message}
                      </li>
                    ))}
                  </ul>
                )}
                {busy && voice.state.status !== "approval" && (
                  <button className="site-cancel" onClick={voice.cancel}>
                    Stop request
                  </button>
                )}
                <div className="site-voice-suggestions">
                  <h3>Try saying</h3>
                  {[
                    "Scroll down",
                    "Go to the top",
                    location.pathname.startsWith("/docs")
                      ? "Find privacy"
                      : location.pathname.startsWith("/playground")
                        ? "Find integration guide"
                        : "Find installation",
                    "Open the docs",
                  ].map((text) => (
                    <button
                      key={text}
                      disabled={
                        busy ||
                        recording ||
                        audioBusy ||
                        ["loading", "unavailable"].includes(provider)
                      }
                      onClick={() => send(text)}
                    >
                      {text}
                      <Icon name="right" size={14} />
                    </button>
                  ))}
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </OpenVoice.Provider>
  );
}
export function SiteVoice({ children }: { children: ReactNode }) {
  const options = useMemo(
    () => ({
      policy: "automatic" as const,
      planner: httpPlanner("/api/voice/plan"),
      host: browserHost({
        includeValues: false,
        routes: [
          { id: "route:home", name: "Home", path: "/" },
          { id: "route:docs", name: "Documentation", path: "/docs" },
          {
            id: "route:playground",
            name: "Playground workspace",
            path: "/playground",
          },
        ],
      }),
    }),
    [],
  );
  return (
    <VoiceProvider options={options}>
      <SiteVoiceRuntime>{children}</SiteVoiceRuntime>
    </VoiceProvider>
  );
}

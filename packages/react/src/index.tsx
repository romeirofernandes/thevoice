"use client";
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useId,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  VoiceController,
  errorMessage,
  type VoiceOptions,
  type VoiceMode,
} from "@thevoice/core";
import {
  MicrophoneCapture,
  stripFinishPhrase,
  transcribeAudio,
  type WakeDetector,
} from "./audio.js";
export {
  browserHost,
  type BrowserHostOptions,
  type RegisteredAction,
  type RouteCapability,
} from "./host.js";
export {
  localWakeDetector,
  MicrophoneCapture,
  transcribeAudio,
  type WakeDetector,
} from "./audio.js";
export type VoiceProviderProps = {
  children: ReactNode;
  options: VoiceOptions;
  transcribe?: (audio: Blob, signal: AbortSignal) => Promise<string>;
  transcribeEndpoint?: string;
  modes?: VoiceMode[];
  wakeDetector?: WakeDetector;
  inactivityMs?: number;
  silenceMs?: number;
  stopPhrase?: string;
  keybinding?: string;
  keybindingBehavior?: "hold" | "toggle";
  defaultMode?: VoiceMode;
  spokenReplies?: boolean;
};
function useVoiceRuntime(props: VoiceProviderProps) {
  const [controller] = useState(() => new VoiceController(props.options));
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const [mode, setMode] = useState<VoiceMode>(props.defaultMode ?? "push-to-talk"),
    [active, setActive] = useState(false),
    [audioStatus, setAudioStatus] = useState<
      "off" | "loading" | "listening" | "transcribing" | "speaking" | "waiting"
    >("off"),
    [audioError, setAudioError] = useState(""),
    [speechOverride, setSpeechOverride] = useState<boolean | null>(null),
    [level, setLevel] = useState(0);
  const capture = useRef(new MicrophoneCapture()),
    abort = useRef<AbortController | null>(null),
    activeRef = useRef(active),
    stateRef = useRef(state),
    modeRef = useRef(mode),
    lastActivity = useRef(Date.now()),
    latest = useRef(props),
    generation = useRef(0);
  latest.current = props;
  activeRef.current = active;
  stateRef.current = state;
  modeRef.current = mode;
  const modes = props.modes ?? ["push-to-talk", "hands-free", "wake-phrase"];
  const spoken = speechOverride ?? props.spokenReplies ?? mode !== "push-to-talk";
  const stop = () => {
    generation.current++;
    setActive(false);
    activeRef.current = false;
    capture.current.stop(true);
    props.wakeDetector?.stop();
    abort.current?.abort();
    window.speechSynthesis?.cancel();
    setAudioStatus("off");
    setLevel(0);
  };
  const record = async () => {
    setAudioError("");
    setAudioStatus("loading");
    lastActivity.current = Date.now();
    const current = generation.current;
    await capture.current.start({
      onStart: () => {
        if (current === generation.current) setAudioStatus("listening");
      },
      handsFree: modeRef.current !== "push-to-talk",
      silenceMs: latest.current.silenceMs,
      onLevel: setLevel,
      onError: (message) => {
        setAudioError(message);
        stop();
      },
      onAudio: async (audio) => {
        setLevel(0);
        setAudioStatus("transcribing");
        abort.current = new AbortController();
        try {
          let text = await (latest.current.transcribe
            ? latest.current.transcribe(audio, abort.current.signal)
            : transcribeAudio(
                latest.current.transcribeEndpoint ?? "/api/voice/transcribe",
                audio,
                abort.current.signal,
              ));
          text = stripFinishPhrase(text, latest.current.stopPhrase);
          if (current !== generation.current) return;
          if (!text.trim()) { setAudioStatus("off"); return; }
          lastActivity.current = Date.now();
          setAudioStatus("off");
          if (
            /^(stop|cancel|stop listening|cancel request)[.!]?$/i.test(
              text.trim(),
            )
          ) {
            controller.cancel();
            stop();
            return;
          }
          if (
            stateRef.current.status === "approval" &&
            /^(yes|approve|confirm|go ahead|continue)[.!]?$/i.test(text.trim())
          )
            await controller.approve();
          else if (
            ["planning", "executing", "approval"].includes(
              stateRef.current.status,
            )
          )
            setAudioError(
              "A request is active. Say cancel to stop it, or approve the pending plan.",
            );
          else await controller.submit(text);
        } catch (error) {
          if (current === generation.current) {
            setAudioError(errorMessage(error));
            stop();
          }
        }
      },
    });
  };
  const toggleRecording = async () => {
    if (activeRef.current) {
      stop();
      return;
    }
    if (audioStatus === "listening") {
      capture.current.stop();
      setAudioStatus("transcribing");
      return;
    }
    if (
      audioStatus === "loading" ||
      audioStatus === "transcribing"
    ) {
      stop();
      return;
    }
    if (audioStatus === "speaking") window.speechSynthesis?.cancel();
    if (mode === "push-to-talk") {
      generation.current++;
      await record();
    } else {
      generation.current++;
      lastActivity.current = Date.now();
      setActive(true);
    }
  };
  const keyboardRuntime = useRef({ toggle: toggleRecording, stop, finish: () => {
    if (audioStatus === "loading") stop();
    else if (audioStatus === "listening") { capture.current.stop(); setAudioStatus("transcribing"); }
  } });
  keyboardRuntime.current = { toggle: toggleRecording, stop, finish: () => {
    if (audioStatus === "loading") stop();
    else if (audioStatus === "listening") { capture.current.stop(); setAudioStatus("transcribing"); }
  } };
  useEffect(() => {
    let held: string | null = null;
    const keydown = (event: KeyboardEvent) => {
      const binding = latest.current.keybinding;
      if (!binding || event.repeat || held || event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
      const parts = binding.toLowerCase().split("+");
      if (event.key.toLowerCase() !== parts.at(-1) || event.ctrlKey !== parts.includes("ctrl") || event.metaKey !== parts.includes("meta") || event.altKey !== parts.includes("alt") || event.shiftKey !== parts.includes("shift")) return;
      if (["planning", "executing"].includes(stateRef.current.status)) return;
      event.preventDefault();
      held = event.code;
      void keyboardRuntime.current.toggle();
    };
    const keyup = (event: KeyboardEvent) => {
      if (!held || (event.code !== held && !["Control", "Alt", "Meta", "Shift"].includes(event.key))) return;
      held = null;
      if (latest.current.keybindingBehavior === "hold" && modeRef.current === "push-to-talk") keyboardRuntime.current.finish();
    };
    const blur = () => { if (held) { held = null; keyboardRuntime.current.stop(); } };
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); window.removeEventListener("blur", blur); };
  }, []);
  useEffect(() => {
    void controller
      .restore()
      .catch(() => setAudioError("Conversation could not be restored."));
    return () => {
      generation.current++;
      capture.current.stop(true);
      latest.current.wakeDetector?.stop();
      abort.current?.abort();
      window.speechSynthesis?.cancel();
      controller.cancel();
    };
  }, [controller]);
  useEffect(() => {
    if (!active || audioStatus !== "off" || ["planning", "executing"].includes(state.status)) return;
    let cancelled = false;
    if (mode === "wake-phrase") {
      if (!props.wakeDetector) {
        setAudioError(
          "Configure a local wake detector before enabling wake-phrase mode.",
        );
        setActive(false);
        return;
      }
      const wakeGeneration = generation.current;
      setAudioStatus("loading");
      void props.wakeDetector
        .start(
          () => {
            if (cancelled || generation.current !== wakeGeneration || !activeRef.current) return;
            props.wakeDetector?.stop();
            void record();
          },
          (message) => {
            setAudioError(message);
            stop();
          },
        )
        .then(() => {
          if (activeRef.current && !cancelled && generation.current === wakeGeneration)
            setAudioStatus((current) =>
              current === "loading" ? "waiting" : current,
            );
        });
      return;
    }
    const timer = setTimeout(() => {
      if (!cancelled && activeRef.current) void record();
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, mode, audioStatus, state.status]);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (Date.now() - lastActivity.current > (props.inactivityMs ?? 120000))
        stop();
    }, 1000);
    return () => clearInterval(timer);
  }, [active, props.inactivityMs]);
  const lastSpoken = useRef("");
  useEffect(() => {
    if (state.status === "planning") {
      lastSpoken.current = "";
      return;
    }
    if (
      !spoken ||
      !["done", "approval", "error"].includes(state.status) ||
      !state.message ||
      lastSpoken.current === state.message ||
      !("speechSynthesis" in window)
    )
      return;
    lastSpoken.current = state.message;
    capture.current.stop(true);
    props.wakeDetector?.stop();
    window.speechSynthesis.cancel();
    setAudioStatus("speaking");
    const utterance = new SpeechSynthesisUtterance(
      state.status === "approval"
        ? `${state.message} Say approve to continue, or cancel.`
        : state.message,
    );
    utterance.lang = "en-US";
    const voices = window.speechSynthesis.getVoices();
    const natural = voices.find(v => v.lang.startsWith("en") && /natural|premium|enhanced/i.test(v.name));
    if (natural) utterance.voice = natural;
    const speakingGeneration = generation.current;
    const end = () => { if (generation.current === speakingGeneration) setAudioStatus("off"); };
    utterance.onend = end;
    utterance.onerror = end;
    window.speechSynthesis.speak(utterance);
    return () => {
      utterance.onend = null;
      utterance.onerror = null;
      window.speechSynthesis.cancel();
    };
  }, [state.status, state.message, spoken]);
  return {
    controller,
    state,
    mode,
    modes,
    active,
    audioStatus,
    audioError,
    level,
    spoken,
    setSpoken: (enabled: boolean) => setSpeechOverride(enabled),
    setMode: (next: VoiceMode) => {
      stop();
      setMode(next);
      lastSpoken.current = "";
    },
    toggleRecording,
    finishRecording: () => keyboardRuntime.current.finish(),
    stop,
    submit: async (text: string) => {
      setAudioError("");
      await controller.submit(text);
    },
    cancel: () => {
      controller.cancel();
      stop();
    },
  };
}
type VoiceContextValue = ReturnType<typeof useVoiceRuntime>;
const Context = createContext<VoiceContextValue | null>(null);
export function VoiceProvider(props: VoiceProviderProps) {
  const voice = useVoiceRuntime(props);
  return <Context.Provider value={voice}>{props.children}</Context.Provider>;
}
export function useVoice() {
  const context = useContext(Context);
  if (!context) throw new Error("Wrap your interface in VoiceProvider.");
  return context;
}
export function VoiceWidget({
  className = "",
  title = "the voice",
}: {
  className?: string;
  title?: string;
}) {
  const id = useId();
  const voice = useVoice();
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const approveButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (voice.state.status === "approval") {
      restoreFocus.current = true;
      approveButton.current?.focus();
    } else if (
      restoreFocus.current &&
      ["done", "error"].includes(voice.state.status)
    ) {
      restoreFocus.current = false;
      input.current?.focus();
    }
  }, [voice.state.status]);
  const busy = ["planning", "executing", "approval"].includes(
    voice.state.status,
  );
  return (
    <section
      className={`tv-widget ${className}`}
      data-thevoice=""
      aria-label="Voice controls"
    >
      <div className="tv-header">
        <span className="tv-mark" aria-hidden="true">
          ◖
        </span>
        <strong>{title}</strong>
        <span
          className="tv-status-dot"
          data-active={voice.audioStatus === "listening"}
        />
        <span>
          {voice.audioStatus === "off" ? voice.state.status : voice.audioStatus}
        </span>
      </div>
      <p className="tv-message" role="status" aria-live="polite">
        {voice.state.message}
      </p>
      {voice.audioError ? (
        <p className="tv-error" role="alert">
          {voice.audioError}
        </p>
      ) : null}
      {voice.state.status === "approval" && voice.state.plan ? (
        <div className="tv-preview">
          <ol>
            {voice.state.plan.steps.map((step) => (
              <li key={step.id}>
                <strong>{step.operation}</strong> {step.target}
                {Object.keys(step.args).length
                  ? ` · ${JSON.stringify(step.args)}`
                  : ""}
              </li>
            ))}
          </ol>
          <div className="tv-actions">
            <button
              type="button"
              className="tv-primary"
              ref={approveButton}
              onClick={() => void voice.controller.approve()}
            >
              Approve plan
            </button>
            <button type="button" onClick={voice.cancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {voice.state.results.length ? (
        <ul className="tv-results" aria-label="Action results">
          {voice.state.results.map((r) => (
            <li key={r.step.id} data-status={r.status}>
              <span>
                {r.status === "completed"
                  ? "✓"
                  : r.status === "failed"
                    ? "!"
                    : "·"}
              </span>
              <span>{r.message}</span>
              <small>{r.status}</small>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="tv-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          const value = text;
          setText("");
          void voice.submit(value).catch((error) => {
            setText(value);
            input.current?.focus();
            console.warn(errorMessage(error));
          });
        }}
      >
        <label className="tv-sr-only" htmlFor={`${id}-command`}>
          Your request
        </label>
        <input
          id={`${id}-command`}
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tell your app what to do…"
          disabled={busy}
          autoComplete="off"
        />
        <button
          className="tv-send"
          disabled={busy || !text.trim()}
          aria-label="Send request"
          type="submit"
        >
          Send
        </button>
      </form>
      <div className="tv-toolbar">
        <button
          type="button"
          className="tv-mic"
          data-listening={voice.audioStatus === "listening"}
          aria-label={
            voice.audioStatus === "listening"
              ? "Finish recording"
              : "Start voice input"
          }
          aria-pressed={voice.audioStatus === "listening" || voice.active}
          onClick={() => void voice.toggleRecording()}
        >
          {voice.audioStatus === "listening" ? "■" : "●"}{" "}
          <span>
            {voice.audioStatus === "listening"
              ? "Finish recording"
              : voice.active
                ? "Stop voice mode"
                : "Use your voice"}
          </span>
        </button>
        <label className="tv-sr-only" htmlFor={`${id}-mode`}>
          Activation mode
        </label>
        <select
          id={`${id}-mode`}
          value={voice.mode}
          onChange={(e) => voice.setMode(e.target.value as VoiceMode)}
        >
          {voice.modes.map((mode) => (
            <option key={mode} value={mode}>
              {mode.replaceAll("-", " ")}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="tv-speech"
          aria-label={
            voice.spoken ? "Mute spoken replies" : "Enable spoken replies"
          }
          aria-pressed={voice.spoken}
          onClick={() => voice.setSpoken(!voice.spoken)}
        >
          {voice.spoken ? "Sound on" : "Sound off"}
        </button>
      </div>
      {busy ? (
        <button className="tv-stop" type="button" onClick={voice.cancel}>
          Stop request
        </button>
      ) : null}
      <div className="tv-level" aria-hidden="true">
        <span style={{ transform: `scaleX(${voice.level})` }} />
      </div>
    </section>
  );
}

export { VoiceAssistant } from "./assistant.js";

export { voiceClient, indexedVoicePlanner } from "./client.js";

"use client";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Mic01Icon, Settings02Icon, StopIcon } from "@hugeicons/core-free-icons";
import { stripFinishPhrase } from "./audio.js";
import { VoiceProvider, useVoice, localWakeDetector, type VoiceProviderProps } from "./index.js";
const ProcessingOrb = lazy(() => import("./orb/shdr-14.js").then(module => ({ default: module.Shdr14 })));
export interface AssistantSettings {
  activation: "keyboard" | "wake-phrase";
  keybindingBehavior: "hold" | "toggle";
  wakePhrase: string;
  keybinding: string;
  silenceMs: number;
  stopPhrase: string;
  liveCaptions: boolean;
}
const defaults: AssistantSettings = { activation: "keyboard", keybindingBehavior: "hold", wakePhrase: "hey voice", keybinding: "Alt+v", silenceMs: 1400, stopPhrase: "", liveCaptions: false };
export function parseAssistantSettings(value: unknown): AssistantSettings {
  const v = value as Partial<AssistantSettings> | null;
  return {
    activation: v?.activation === "wake-phrase" ? "wake-phrase" : "keyboard",
    keybindingBehavior: v?.keybindingBehavior === "toggle" ? "toggle" : "hold",
    wakePhrase: typeof v?.wakePhrase === "string" && v.wakePhrase.trim().length >= 2 ? v.wakePhrase.slice(0, 80) : defaults.wakePhrase,
    keybinding: typeof v?.keybinding === "string" && v.keybinding.trim() ? v.keybinding.slice(0, 40) : defaults.keybinding,
    silenceMs: typeof v?.silenceMs === "number" && Number.isFinite(v.silenceMs) ? Math.min(10000, Math.max(500, v.silenceMs)) : defaults.silenceMs,
    stopPhrase: typeof v?.stopPhrase === "string" ? v.stopPhrase.slice(0, 80) : defaults.stopPhrase,
    liveCaptions: v?.liveCaptions === true,
  };
}
export function VoiceAssistant({ children, settings: initial, storageKey = "thevoice:preferences", className, style, ...props }: Omit<VoiceProviderProps, "children"> & { children?: ReactNode; settings?: Partial<AssistantSettings>; storageKey?: string; className?: string; style?: CSSProperties }) {
  const initialSettings = useMemo(() => parseAssistantSettings({ ...defaults, ...initial }), []);
  const [settings, setSettings] = useState(initialSettings);
  const [remember, setRemember] = useState(false);
  useEffect(() => {
    try { const saved = localStorage.getItem(storageKey); if (saved) { setSettings(parseAssistantSettings({ ...initialSettings, ...JSON.parse(saved) })); setRemember(true); } } catch { /* Disabled storage keeps session defaults. */ }
  }, [storageKey, initialSettings]);
  const wakeDetector = useMemo(() => settings.activation === "wake-phrase" ? localWakeDetector(settings.wakePhrase) : undefined, [settings.activation, settings.wakePhrase]);
  const update = (next: AssistantSettings, persist = remember) => {
    next = parseAssistantSettings(next); setSettings(next); setRemember(persist);
    try { if (persist) localStorage.setItem(storageKey, JSON.stringify(next)); else localStorage.removeItem(storageKey); } catch { /* Session settings still work. */ }
  };
  return <VoiceProvider {...props} spokenReplies={props.spokenReplies ?? true} modes={["push-to-talk", "wake-phrase"]}
    defaultMode={settings.activation === "wake-phrase" ? "wake-phrase" : "push-to-talk"}
    wakeDetector={props.wakeDetector ?? wakeDetector} silenceMs={settings.silenceMs}
    stopPhrase={settings.activation === "wake-phrase" ? settings.stopPhrase : undefined}
    keybinding={settings.keybinding} keybindingBehavior={settings.keybindingBehavior}>
    {children}<AssistantPanel settings={settings} update={update} remember={remember} className={className} style={style} />
  </VoiceProvider>;
}
interface Recognition {
  continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null; start(): void; abort(): void;
}
function AssistantPanel({ settings, update, remember, className, style }: { className?: string; style?: CSSProperties; settings: AssistantSettings; update: (s: AssistantSettings, persist?: boolean) => void; remember: boolean }) {
  const voice = useVoice();
  const runtime = useRef(voice); runtime.current = voice;
  const [preferences, setPreferences] = useState(false);
  const [caption, setCaption] = useState("");
  const [captionError, setCaptionError] = useState("");
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(media.matches); change(); media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    runtime.current.setMode(settings.activation === "wake-phrase" ? "wake-phrase" : "push-to-talk");
  }, [settings.activation, settings.wakePhrase, settings.keybinding, settings.keybindingBehavior]);
  useEffect(() => {
    if (voice.audioStatus !== "listening" || (!settings.liveCaptions && !(settings.activation === "wake-phrase" && settings.stopPhrase))) return;
    const scope = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Constructor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    if (!Constructor) { setCaptionError("Use a pause to finish. Browser captions are unavailable."); return; }
    const recognition = new Constructor(); let disposed = false;
    recognition.continuous = true; recognition.interimResults = true;
    recognition.onresult = event => {
      const text = Array.from(event.results).map(r => r[0].transcript).join(" ");
      if (settings.liveCaptions) setCaption(text);
      const normalized = text.toLowerCase().replace(/[.!?,]+$/g, "").trim();
      if (settings.activation === "wake-phrase" && settings.stopPhrase && stripFinishPhrase(normalized, settings.stopPhrase) !== normalized) runtime.current.finishRecording();
    };
    recognition.onerror = () => { if (!disposed) setCaptionError("Preview unavailable. Your recording still works."); };
    setCaption(""); setCaptionError("");
    try { recognition.start(); } catch { setCaptionError("Preview unavailable."); }
    return () => { disposed = true; recognition.abort(); };
  }, [voice.audioStatus, settings.liveCaptions, settings.stopPhrase, settings.activation]);
  const listening = voice.audioStatus === "listening";
  const processing = ["loading", "transcribing"].includes(voice.audioStatus) || ["planning", "executing"].includes(voice.state.status);
  const replying = voice.audioStatus === "speaking";
  const response = ["done", "error", "approval"].includes(voice.state.status) ? voice.state.message : "";
  const hint = settings.activation === "wake-phrase" ? voice.active ? `Waiting for “${settings.wakePhrase}”` : "Enable wake phrase"
    : settings.keybindingBehavior === "hold" ? `Hold ${settings.keybinding} to speak` : `Press ${settings.keybinding} to speak`;
  const status = listening ? settings.activation === "wake-phrase" ? "Listening · pause when you're done" : settings.keybindingBehavior === "hold" ? "Listening · release to send" : "Listening · press again to send"
    : processing ? "Working on it…" : replying ? "Speaking" : hint;
  const toggle = () => { if (!processing) void voice.toggleRecording(); };
  return <aside className={`tv-assistant ${className ?? ""}`} style={style} data-thevoice="" aria-label="Voice assistant">
    <div className="tv-compact">
      {(listening || processing || replying) && <div className="tv-feedback" aria-hidden="true">
        {listening ? <div className="tv-waveform">{Array.from({ length: 23 }, (_, i) => <i key={i} style={{ height: `${4 + voice.level * (12 + 22 * Math.abs(Math.sin(i * 1.8)))}px` }} />)}</div>
          : processing || replying ? reduced ? <span className="tv-static-orb" /> : <Suspense fallback={<span className="tv-static-orb" />}><ProcessingOrb size={52} state={replying ? "speaking" : "thinking"} /></Suspense>
          : <span className="tv-idle-mark"><HugeiconsIcon icon={Mic01Icon} size={24} /></span>}
      </div>}
      <div className="tv-compact-copy"><strong>the voice</strong><span role="status">{status}</span></div>
      <button type="button" className="tv-mic-control" disabled={processing} aria-label={voice.active ? "Disable wake phrase" : listening ? "Send recording" : "Start voice input"}
        onPointerDown={event => { if (settings.activation === "keyboard" && settings.keybindingBehavior === "hold" && !processing) { event.currentTarget.setPointerCapture(event.pointerId); toggle(); } }}
        onPointerUp={() => { if (settings.activation === "keyboard" && settings.keybindingBehavior === "hold") voice.finishRecording(); }}
        onPointerCancel={() => voice.stop()}
        onKeyDown={event => { if (settings.activation === "keyboard" && settings.keybindingBehavior === "hold" && [" ", "Enter"].includes(event.key)) { event.preventDefault(); if (!event.repeat) toggle(); } }}
        onKeyUp={event => { if (settings.activation === "keyboard" && settings.keybindingBehavior === "hold" && [" ", "Enter"].includes(event.key)) { event.preventDefault(); voice.finishRecording(); } }}
        onClick={() => { if (settings.activation === "wake-phrase" || settings.keybindingBehavior === "toggle") toggle(); }}>
        <HugeiconsIcon icon={listening || voice.active ? StopIcon : Mic01Icon} size={18} />
      </button>
      <button type="button" className="tv-settings-toggle" aria-label="Voice settings" aria-expanded={preferences} onClick={() => setPreferences(!preferences)}><HugeiconsIcon icon={Settings02Icon} size={18} /></button>
    </div>
    {response && <p className="tv-response" role="status">{voice.state.status === "approval" ? voice.state.plan?.message || response : response}</p>}
    {voice.audioError && <p className="tv-error" role="alert">{voice.audioError}</p>}
    {listening && settings.liveCaptions && caption && <p className="tv-caption">{caption}</p>}
    {listening && captionError && <p className="tv-caption">{captionError}</p>}
    {voice.state.status === "approval" && <div className="tv-confirm"><button type="button" onClick={() => void voice.controller.approve()}>Confirm</button><button type="button" onClick={voice.cancel}>Cancel</button></div>}
    {(processing || listening) && <button type="button" className="tv-cancel" onClick={voice.cancel}>Cancel request</button>}
    {preferences && <div className="tv-preferences" aria-label="Voice preferences">
      <label>Activation<select value={settings.activation} onChange={e => update({ ...settings, activation: e.target.value as AssistantSettings["activation"] })}><option value="keyboard">Keyboard</option><option value="wake-phrase">Wake phrase</option></select></label>
      {settings.activation === "keyboard" ? <>
        <label>Shortcut<input defaultValue={settings.keybinding} onBlur={e => update({ ...settings, keybinding: e.target.value })} /></label>
        <label>Recording<select value={settings.keybindingBehavior} onChange={e => update({ ...settings, keybindingBehavior: e.target.value as "hold" | "toggle" })}><option value="hold">Hold to speak</option><option value="toggle">Press to start / press to send</option></select></label>
      </> : <>
        <label>Wake phrase<input defaultValue={settings.wakePhrase} onBlur={e => update({ ...settings, wakePhrase: e.target.value })} /></label>
        <label>Pause before sending (ms)<input type="number" min="500" max="10000" defaultValue={settings.silenceMs} onBlur={e => update({ ...settings, silenceMs: Number(e.target.value) })} /></label>
        <label>Finish phrase (optional)<input value={settings.stopPhrase} onChange={e => update({ ...settings, stopPhrase: e.target.value })} /></label>
        <small>Spoken finish uses your browser's speech service. A pause works without it.</small>
      </>}
      <label className="tv-check"><input type="checkbox" checked={voice.spoken} onChange={e => voice.setSpoken(e.target.checked)} />Read replies aloud</label>
      <label className="tv-check"><input type="checkbox" checked={settings.liveCaptions} onChange={e => update({ ...settings, liveCaptions: e.target.checked })} />Live captions (browser service)</label>
      <label className="tv-check"><input type="checkbox" checked={remember} onChange={e => update(settings, e.target.checked)} />Remember on this device</label>
    </div>}
  </aside>;
}

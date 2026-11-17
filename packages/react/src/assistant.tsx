"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { stripFinishPhrase } from "./audio.js";
import { VoiceProvider, VoiceWidget, useVoice, localWakeDetector, type VoiceProviderProps } from "./index.js";

export interface AssistantSettings {
  wakePhrase: string;
  keybinding: string;
  silenceMs: number;
  stopPhrase: string;
  liveCaptions: boolean;
}
const defaults: AssistantSettings = { wakePhrase: "hey voice", keybinding: "Alt+v", silenceMs: 1100, stopPhrase: "", liveCaptions: false };
function parseSettings(value: unknown): AssistantSettings {
  const v = value as Partial<AssistantSettings> | null;
  return {
    wakePhrase: typeof v?.wakePhrase === "string" ? v.wakePhrase.slice(0, 80) : defaults.wakePhrase,
    keybinding: typeof v?.keybinding === "string" ? v.keybinding.slice(0, 40) : defaults.keybinding,
    silenceMs: typeof v?.silenceMs === "number" && Number.isFinite(v.silenceMs) ? Math.min(10000, Math.max(500, v.silenceMs)) : defaults.silenceMs,
    stopPhrase: typeof v?.stopPhrase === "string" ? v.stopPhrase.slice(0, 80) : defaults.stopPhrase,
    liveCaptions: v?.liveCaptions === true,
  };
}
export function VoiceAssistant({ children, settings: initial, storageKey = "thevoice:preferences", ...props }: Omit<VoiceProviderProps, "children"> & { children?: ReactNode; settings?: Partial<AssistantSettings>; storageKey?: string }) {
  const [settings, setSettings] = useState(() => parseSettings({ ...defaults, ...initial }));
  const [remember, setRemember] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) { setSettings(parseSettings(JSON.parse(saved))); setRemember(true); }
    } catch { /* Storage may be disabled. Developer defaults remain usable. */ }
  }, [storageKey]);
  const wakeDetector = useMemo(() => settings.wakePhrase.trim().length >= 2 ? localWakeDetector(settings.wakePhrase) : undefined, [settings.wakePhrase]);
  const update = (next: AssistantSettings, persist = remember) => {
    next = parseSettings(next);
    setSettings(next);
    setRemember(persist);
    try { if (persist) localStorage.setItem(storageKey, JSON.stringify(next)); else localStorage.removeItem(storageKey); } catch { /* Session settings still work. */ }
  };
  return <VoiceProvider {...props} wakeDetector={props.wakeDetector ?? wakeDetector} silenceMs={settings.silenceMs} stopPhrase={settings.stopPhrase} keybinding={settings.keybinding}>
    {children}<AssistantPanel settings={settings} update={update} remember={remember} />
  </VoiceProvider>;
}
interface Recognition {
  continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start(): void; abort(): void;
}
function AssistantPanel({ settings, update, remember }: { settings: AssistantSettings; update: (s: AssistantSettings, persist?: boolean) => void; remember: boolean }) {
  const voice = useVoice();
  const [open, setOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [captionError, setCaptionError] = useState("");
  useEffect(() => {
    if (voice.audioStatus !== "listening" || (!settings.liveCaptions && !settings.stopPhrase)) return;
    const scope = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Constructor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    if (!Constructor) { setCaptionError("Browser captions and spoken finish are unavailable. Use silence or Finish recording."); return; }
    const recognition = new Constructor();
    let disposed = false;
    recognition.continuous = true; recognition.interimResults = true;
    recognition.onresult = event => {
      const text = Array.from(event.results).map(r => r[0].transcript).join(" ");
      if (settings.liveCaptions) setCaption(text);
      const normalized = text.toLowerCase().replace(/[.!?,]+$/g, "").trim();
      if (settings.stopPhrase && stripFinishPhrase(normalized, settings.stopPhrase) !== normalized) voice.finishRecording();
    };
    recognition.onerror = () => { if (!disposed) setCaptionError("Browser preview unavailable. Recording still works; use silence or Finish recording."); };
    recognition.onend = () => {};
    setCaption(""); setCaptionError("");
    try { recognition.start(); } catch { setCaptionError("Browser preview could not start."); }
    return () => { disposed = true; recognition.abort(); };
  }, [voice.audioStatus, settings.liveCaptions, settings.stopPhrase]);
  return <aside className="tv-assistant" data-thevoice="">
    <button type="button" className="tv-launcher" aria-expanded={open} onClick={() => setOpen(!open)}> {open ? "Close voice" : "Speak now"}</button>
    {open && <div className="tv-panel"><VoiceWidget />
      {settings.liveCaptions && caption && <p role="status">{caption}</p>}
      {captionError && <p role="status">{captionError}</p>}
      <div className="tv-suggestions">{["Scroll down", "Go to the top", "What can I do here?"].map(text => <button type="button" key={text} onClick={() => void voice.submit(text)}>{text}</button>)}</div>
      <details><summary>Voice settings</summary>
        <label>Wake phrase<input value={settings.wakePhrase} onChange={e => update({ ...settings, wakePhrase: e.target.value })} /></label>
        <label>Shortcut<input value={settings.keybinding} onChange={e => update({ ...settings, keybinding: e.target.value })} /></label>
        <label>Silence before sending (ms)<input type="number" min="500" max="10000" value={settings.silenceMs} onChange={e => update({ ...settings, silenceMs: Number(e.target.value) })} /></label>
        <label>Finish phrase<input value={settings.stopPhrase} onChange={e => update({ ...settings, stopPhrase: e.target.value })} /></label>
        <label><input type="checkbox" checked={settings.liveCaptions} onChange={e => update({ ...settings, liveCaptions: e.target.checked })} />Live captions</label>
        <p>Browser captions and spoken finish may process audio online. Silence detection works without them.</p>
        <label><input type="checkbox" checked={remember} onChange={e => update(settings, e.target.checked)} />Remember on this device</label>
      </details>
    </div>}
  </aside>;
}

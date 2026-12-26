import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { VoiceAgent, type AgentOptions } from "../core/agent.js";
import type { AgentState, Host, Planner } from "../core/types.js";
import { browserHost, type BrowserHostOptions } from "./host.js";
import { voiceClient } from "./client.js";
import { Microphone } from "./audio.js";

export interface VoiceConfig extends Pick<AgentOptions, "map" | "flows" | "budget" | "maxSteps" | "confirm">, BrowserHostOptions {
  endpoint?: string;
  /** Bring your own instead of the built-in endpoint. */
  planner?: Planner;
  transcribe?: (audio: Blob, signal: AbortSignal) => Promise<string>;
  host?: Host;
  /** Remember the task across page loads until the tab closes. On by default. */
  remember?: boolean;
}
export interface VoiceControls {
  state: AgentState;
  listening: "off" | "starting" | "on" | "writing";
  /** The loudness right now, 0 to 1. Read it in an animation frame, it doesn't re-render. */
  level: { current: number };
  problem: string;
  send(text: string): void;
  /** Start listening, or send what was said so far. */
  talk(): void;
  approve(): void;
  decline(): void;
  /** Stop listening and stop the task. */
  cancel(): void;
  forget(): void;
}
const session = () => { try { return window.sessionStorage; } catch { return undefined; } };

export function useVoiceAgent(config: VoiceConfig): VoiceControls {
  const latest = useRef(config);
  latest.current = config;
  const { agent, transcribe } = useMemo(() => {
    const client = voiceClient(config.endpoint);
    const live = browserHost({
      get exclude() { return latest.current.exclude; }, get includeValues() { return latest.current.includeValues; },
      get actions() { return latest.current.actions; }, get root() { return latest.current.root; },
      get navigate() { return latest.current.navigate; },
    });
    const agent = new VoiceAgent({
      host: config.host ?? live,
      planner: (request, signal) => (latest.current.planner ?? client.planner)(request, signal),
      storage: config.remember === false || typeof window === "undefined" ? undefined : session(),
    });
    return { agent, transcribe: (audio: Blob, signal: AbortSignal) => (latest.current.transcribe ?? client.transcribe)(audio, signal) };
  }, [config.endpoint, config.host, config.remember]);
  agent.configure({ map: config.map, flows: config.flows, budget: config.budget, maxSteps: config.maxSteps, confirm: config.confirm });
  const state = useSyncExternalStore(agent.subscribe, agent.getState, agent.getState);
  const [listening, setListening] = useState<VoiceControls["listening"]>("off");
  const [problem, setProblem] = useState("");
  const level = useRef(0);
  const microphone = useRef<Microphone>(undefined);
  const writing = useRef<AbortController>(undefined);
  useEffect(() => {
    // `usethevoice learn` and tests drive the agent from outside. Never exposed on a real address.
    if (["localhost", "127.0.0.1"].includes(location.hostname)) (window as unknown as { __usethevoice?: VoiceAgent }).__usethevoice = agent;
    void agent.restore(); return () => { microphone.current?.stop(true); writing.current?.abort(); };
  }, [agent]);

  const send = useCallback((text: string) => { setProblem(""); void agent.send(text); }, [agent]);
  const talk = useCallback(() => {
    if (listening === "on") return microphone.current?.stop();
    if (listening !== "off") return;
    setProblem(""); setListening("starting");
    const mic = microphone.current ??= new Microphone();
    void mic.start({
      onStart: () => setListening("on"),
      onLevel: value => { level.current = value; },
      onError: message => { level.current = 0; setListening("off"); setProblem(message); },
      onAudio: async audio => {
        level.current = 0; setListening("writing");
        const abort = writing.current = new AbortController();
        try {
          const text = await transcribe(audio, abort.signal);
          setListening("off");
          if (text.trim()) send(text); else setProblem("I didn't hear anything. Try again, or type.");
        } catch (error) { if (!abort.signal.aborted) { setListening("off"); setProblem(error instanceof Error ? error.message : "I couldn't hear that. Try typing."); } }
      },
    });
  }, [listening, send, transcribe]);
  const cancel = useCallback(() => { microphone.current?.stop(true); writing.current?.abort(); level.current = 0; setListening("off"); agent.cancel(); }, [agent]);
  return { state, listening, level, problem, send, talk, cancel, approve: useCallback(() => agent.approve(), [agent]), decline: useCallback(() => agent.decline(), [agent]), forget: useCallback(() => agent.forget(), [agent]) };
}

const Context = createContext<VoiceControls | undefined>(undefined);
/** For building your own interface. Wrap your app, then call useVoice() anywhere inside. */
export function VoiceProvider({ children, ...config }: VoiceConfig & { children: ReactNode }) {
  return <Context.Provider value={useVoiceAgent(config)}>{children}</Context.Provider>;
}
export function useVoice() {
  const value = useContext(Context);
  if (!value) throw new Error("useVoice needs a VoiceProvider above it.");
  return value;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { VoiceAgent, type AgentOptions } from "../core/agent.js";
import type { AgentState, Host, Planner } from "../core/types.js";
import { browserHost, type BrowserHostOptions } from "./host.js";
import { voiceClient } from "./client.js";
import { Microphone } from "./audio.js";

export interface VoiceConfig
  extends
    Pick<AgentOptions, "map" | "flows" | "budget" | "maxSteps" | "confirm" | "hideContacts" | "onActivity">,
    BrowserHostOptions {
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
  /** True while someone holds the key or button down. Pauses don't end what they're saying until you set it back. */
  hold(on: boolean): void;
  holding: boolean;
  approve(): void;
  decline(): void;
  /** Stop listening and stop the task. */
  cancel(): void;
  forget(): void;
}
const session = () => {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
};

export function useVoiceAgent(config: VoiceConfig): VoiceControls {
  const latest = useRef(config);
  latest.current = config;
  const { agent, transcribe } = useMemo(() => {
    const client = voiceClient(config.endpoint);
    const live = browserHost({
      get exclude() {
        return latest.current.exclude;
      },
      get includeValues() {
        return latest.current.includeValues;
      },
      get actions() {
        return latest.current.actions;
      },
      get root() {
        return latest.current.root;
      },
      get navigate() {
        return latest.current.navigate;
      },
    });
    const agent = new VoiceAgent({
      host: config.host ?? live,
      planner: (request, signal) => (latest.current.planner ?? client.planner)(request, signal),
      onActivity: activity => {
        latest.current.onActivity?.(activity);
        if (!latest.current.planner) client.report(activity);
      },
      storage: config.remember === false || typeof window === "undefined" ? undefined : session(),
    });
    return {
      agent,
      transcribe: (audio: Blob, signal: AbortSignal) => (latest.current.transcribe ?? client.transcribe)(audio, signal),
    };
  }, [config.endpoint, config.host, config.remember]);
  agent.configure({
    map: config.map,
    flows: config.flows,
    budget: config.budget,
    maxSteps: config.maxSteps,
    confirm: config.confirm,
    hideContacts: config.hideContacts,
  });
  const state = useSyncExternalStore(agent.subscribe, agent.getState, agent.getState);
  const [listening, setListening] = useState<VoiceControls["listening"]>("off");
  const [problem, setProblem] = useState("");
  const level = useRef(0);
  const patient = useRef(false),
    [holding, setHolding] = useState(false);
  const hold = useCallback((on: boolean) => {
    patient.current = on;
    setHolding(on);
  }, []);
  const microphone = useRef<Microphone>(undefined);
  const writing = useRef<AbortController>(undefined);
  useEffect(() => {
    // `usethevoice learn` and tests drive the agent from outside. Never exposed on a real address.
    if (["localhost", "127.0.0.1"].includes(location.hostname))
      (window as unknown as { __usethevoice?: VoiceAgent }).__usethevoice = agent;
    void agent.restore();
    return () => {
      microphone.current?.stop(true);
      writing.current?.abort();
    };
  }, [agent]);

  const send = useCallback(
    (text: string) => {
      // Typing instead of answering the microphone question is an answer too.
      microphone.current?.stop(true);
      writing.current?.abort();
      level.current = 0;
      setListening("off");
      setProblem("");
      void agent.send(text);
    },
    [agent],
  );
  const talk = useCallback(() => {
    if (listening === "on") return microphone.current?.stop();
    if (listening !== "off") return;
    setProblem("");
    setListening("starting");
    const mic = (microphone.current ??= new Microphone());
    void mic.start({
      onStart: () => setListening("on"),
      patient: () => patient.current,
      onLevel: value => {
        level.current = value;
      },
      onError: message => {
        level.current = 0;
        setListening("off");
        setProblem(message);
      },
      onAudio: async audio => {
        level.current = 0;
        setListening("writing");
        const abort = (writing.current = new AbortController());
        try {
          const text = await transcribe(audio, abort.signal);
          setListening("off");
          if (text.trim()) send(text);
          else setProblem("I didn't hear anything. Try again, or type.");
        } catch (error) {
          if (!abort.signal.aborted) {
            setListening("off");
            setProblem(error instanceof Error ? error.message : "I couldn't hear that. Try typing.");
          }
        }
      },
    });
  }, [listening, send, transcribe]);
  const cancel = useCallback(() => {
    microphone.current?.stop(true);
    writing.current?.abort();
    level.current = 0;
    hold(false);
    setListening("off");
    agent.cancel();
  }, [agent, hold]);
  return {
    state,
    listening,
    level,
    problem,
    send,
    talk,
    hold,
    holding,
    cancel,
    approve: useCallback(() => agent.approve(), [agent]),
    decline: useCallback(() => agent.decline(), [agent]),
    forget: useCallback(() => agent.forget(), [agent]),
  };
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

const heldAfter = 350;
/** Alt and a letter: tap to start and tap to send, or hold it down and let go to send. */
export function useTalkKey(voice: VoiceControls, key: string | false = "v") {
  const latest = useRef(voice);
  latest.current = voice;
  useEffect(() => {
    if (!key) return;
    let down = false,
      held = false,
      timer: ReturnType<typeof setTimeout> | undefined;
    // On a Mac, Alt changes the letter, so match the physical key too.
    const ours = (event: KeyboardEvent) =>
      event.key.toLowerCase() === key.toLowerCase() || event.code === `Key${key.toUpperCase()}`;
    const press = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || !ours(event)) return;
      event.preventDefault();
      if (event.repeat || down) return;
      const starting = latest.current.listening === "off";
      latest.current.talk();
      if (!starting) return;
      down = true;
      held = false;
      timer = setTimeout(() => {
        held = true;
        latest.current.hold(true);
      }, heldAfter);
    };
    const release = () => {
      if (!down) return;
      down = false;
      clearTimeout(timer);
      if (!held) return;
      latest.current.hold(false);
      // Let go before the microphone was ready, say to answer the browser's question: it carries on as a tap.
      if (latest.current.listening === "on") latest.current.talk();
    };
    const lift = (event: KeyboardEvent) => {
      if (event.key === "Alt" || ours(event)) release();
    };
    addEventListener("keydown", press, true);
    addEventListener("keyup", lift, true);
    addEventListener("blur", release);
    return () => {
      clearTimeout(timer);
      removeEventListener("keydown", press, true);
      removeEventListener("keyup", lift, true);
      removeEventListener("blur", release);
    };
  }, [key]);
}

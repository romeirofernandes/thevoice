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
import { canListen, Ears, phrasesOf, unwrap, type HandsFreeOptions, type HandsFreeState } from "./handsfree.js";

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
  /** Lets people turn on "hey voice", so nobody needs a key or a click. Off by default. */
  handsFree?: boolean | HandsFreeOptions;
}
export interface HandsFreeControls {
  state: HandsFreeState;
  /** The request so far, while they're still talking. */
  heard: string;
  /** What to say to start and to send. */
  start: string;
  end: string;
  /** Call it from a click the first time, because the browser asks about the microphone. It's remembered after that. */
  turn(on: boolean): void;
  /** Goes up each time they say "never mind" with nothing running. Close your panel when it does. */
  dismissed: number;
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
  handsFree: HandsFreeControls;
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
  /** Hands-free: Whisper writes it down better than the browser does. If it can't, the browser's words will do. */
  const said = async (text: string, audio: Blob | undefined, phrases: ReturnType<typeof phrasesOf>) => {
    if (!audio) return send(text);
    setListening("writing");
    const abort = (writing.current = new AbortController());
    const better = await transcribe(audio, abort.signal).catch(() => "");
    if (!abort.signal.aborted) send(unwrap(better, phrases) || text);
  };
  const hush = () => {
    if (listening === "off" && !problem) return;
    microphone.current?.stop(true);
    writing.current?.abort();
    level.current = 0;
    setListening("off");
    setProblem("");
  };
  const { handsFree, problem: deaf } = useHandsFree(config.handsFree, { state, listening, said, hush, cancel, agent });
  return {
    handsFree,
    state,
    listening,
    level,
    problem: problem || deaf,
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

const remembered = "usethevoice:hands-free";
const store = (on?: boolean) => {
  try {
    if (on !== undefined) localStorage.setItem(remembered, on ? "on" : "off");
    return localStorage.getItem(remembered) === "on";
  } catch {
    return false;
  }
};
/** Listens for the wake phrase while it's on, the tab is showing and nothing else is using the microphone. */
function useHandsFree(
  config: VoiceConfig["handsFree"],
  {
    state,
    listening,
    said,
    hush,
    cancel,
    agent,
  }: Pick<VoiceControls, "state" | "listening" | "cancel"> & {
    agent: VoiceAgent;
    hush(): void;
    said(text: string, audio: Blob | undefined, phrases: ReturnType<typeof phrasesOf>): void;
  },
): { handsFree: HandsFreeControls; problem: string } {
  const options = typeof config === "object" ? config : {},
    enabled = !!config,
    wording = JSON.stringify(options);
  const [on, setOn] = useState(false),
    [able, setAble] = useState(false),
    [shown, setShown] = useState(true);
  const [phase, setPhase] = useState<HandsFreeState>("off"),
    [heard, setHeard] = useState(""),
    [problem, setProblem] = useState(""),
    [dismissed, setDismissed] = useState(0);
  const latest = useRef({ state, said, hush, cancel, agent });
  latest.current = { state, said, hush, cancel, agent };
  const ears = useRef<Ears>(undefined);
  useEffect(() => {
    if (!enabled || !canListen()) return setAble(false);
    setAble(true);
    const look = () => setShown(!document.hidden);
    look();
    document.addEventListener("visibilitychange", look);
    let gone = false;
    // Coming back to the site carries on, but never with a surprise question about the microphone.
    if (store())
      void navigator.permissions
        ?.query({ name: "microphone" as PermissionName })
        .then(permission => !gone && permission.state === "granted" && setOn(true))
        .catch(() => {});
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", look);
    };
  }, [enabled]);
  const active = enabled && able && on && shown && listening === "off";
  useEffect(() => {
    if (!active) return;
    const own = (ears.current = new Ears({
      options: JSON.parse(wording) as HandsFreeOptions,
      onPreparing: () => setPhase("preparing"),
      onReady: () => setPhase("waiting"),
      onNothing: () =>
        setProblem(
          "I haven't heard a word yet. If you've been talking, switch to your computer's own microphone. Bluetooth earbuds don't always work here.",
        ),
      onState: next => {
        if (next === "hearing") setProblem("");
        setPhase(next);
      },
      onHeard: setHeard,
      onSaid: (text, audio) => latest.current.said(text, audio, phrasesOf(JSON.parse(wording) as HandsFreeOptions)),
      onReply: reply => (reply === "yes" ? latest.current.agent.approve() : latest.current.agent.decline()),
      onStop: () => {
        const { status } = latest.current.state;
        if (["thinking", "acting", "approval"].includes(status)) latest.current.cancel();
        else setDismissed(count => count + 1);
      },
      onGaveUp: () => setProblem("I stopped listening, and nothing was sent."),
      onProblem: message => {
        setOn(false);
        setProblem(message);
      },
    }));
    void own.start();
    return () => {
      own.stop();
      ears.current = undefined;
      setPhase("off");
      setHeard("");
    };
  }, [active, wording]);
  const label = state.pending?.label ?? "";
  useEffect(() => {
    const { status, result } = state;
    if (["thinking", "acting", "approval"].includes(status)) setProblem("");
    ears.current?.turn.want(
      status === "approval"
        ? { kind: "approval", label }
        : status === "thinking" || status === "acting"
          ? { kind: "busy" }
          : status === "done" && result === "asked"
            ? { kind: "answer" }
            : { kind: "request" },
    );
  }, [state.status, state.result, label, active]);
  const turn = useCallback((next: boolean) => {
    // They switched to this, so whatever the microphone button was doing is over.
    latest.current.hush();
    store(next);
    setProblem("");
    setOn(next);
  }, []);
  const { start, end } = phrasesOf(options);
  return {
    problem,
    handsFree: {
      // On, but resting while the microphone button is in use or another tab is in front.
      state: !able ? "unsupported" : !on ? "off" : phase === "off" ? "waiting" : phase,
      heard,
      start: start[0] ?? "",
      end: end[0] ?? "",
      turn,
      dismissed,
    },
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

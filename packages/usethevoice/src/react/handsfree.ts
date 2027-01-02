import { replyTo } from "../core/agent.js";
import { problem } from "./audio.js";

export interface HandsFreeOptions {
  /** What wakes it up. "hey voice" by default. */
  start?: string | string[];
  /** What sends it. "that's it" by default. Pauses never send anything. */
  end?: string | string[];
  /** The language to listen for, such as "en-IN". The browser's own English by default. */
  language?: string;
}
/** waiting: only listening for the wake phrase. hearing: writing down a request. */
export type HandsFreeState = "unsupported" | "off" | "preparing" | "waiting" | "hearing";

/** The parts of the browser's speech recognition this uses. TypeScript doesn't know the newer ones yet. */
interface Recogniser extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  /** Older ones ignore the track and use the default microphone, which is the same one. */
  start(track?: MediaStreamTrack): void;
  /** Writes down what it has, then ends. */
  stop(): void;
  abort(): void;
}
interface RecogniserKind {
  new (): Recogniser;
  available(options: object): Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  install(options: object): Promise<boolean>;
}
interface Results extends Event {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

const list = (value: string | string[] | undefined, fallback: string) =>
  [value ?? fallback].flat().filter(phrase => bare(phrase));
/** Words only, so "That’s it." and "thats it" are the same. */
const bare = (text: string) =>
  text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);
/** Where the phrase ends, counted in words, or -1. */
const after = (text: string, phrases: string[], last = false) => {
  const said = words(text).map(bare);
  for (const phrase of phrases) {
    const wanted = bare(phrase).split(" ");
    for (let i = last ? said.length - wanted.length : 0; i >= 0 && i + wanted.length <= said.length; i++)
      if (wanted.every((word, j) => said[i + j] === word)) return i + wanted.length;
  }
  return -1;
};
/** Ends in the middle of one of these phrases, like "delete it that's". */
const partway = (text: string, phrases: string[]) => {
  const said = words(text).map(bare);
  return phrases.some(phrase => {
    const wanted = bare(phrase).split(" ");
    return wanted.some(
      (_, n) => n > 0 && n <= said.length && wanted.slice(0, n).join(" ") === said.slice(-n).join(" "),
    );
  });
};
/** How browsers write "hey voice" when they get it a little wrong. Only counts as the first thing said. */
const nearly = [
  ...["hey", "he", "his", "hay", "hi", "hear", "heavy"].flatMap(hey => [`${hey} voice`, `${hey} voices`]),
  "hey boys",
  "hey boyce",
];
type Phrases = { start: string[]; end: string[]; nearly: string[] };
/** How many words to skip to get past the wake phrase, or -1. */
const woken = (text: string, { start, nearly }: Phrases) => {
  const at = after(text, start);
  return at >= 0 ? at : after(words(text).slice(0, 2).join(" "), nearly);
};
export const phrasesOf = (options: HandsFreeOptions = {}) => ({
  start: list(options.start, "hey voice"),
  end: list(options.end, "that's it"),
  nearly: options.start ? [] : nearly,
});

/** What they asked for, without the phrases around it. Whisper writes those down too. */
export const unwrap = (text: string, phrases: Phrases) => {
  const rest = words(text).slice(Math.max(0, woken(text, phrases)));
  const phrase = phrases.end.find(phrase => after(rest.join(" "), [phrase], true) >= 0);
  return rest
    .slice(0, phrase ? -bare(phrase).split(" ").length : undefined)
    .join(" ")
    .replace(/[\s,;:-]+$/, "");
};

/** What the person is being asked for. A plain yes or no only counts while there's something to agree to. */
export type Wanted = { kind: "request" } | { kind: "busy" } | { kind: "answer" } | { kind: "approval"; label: string };
export interface TurnEvents {
  onState(state: "waiting" | "hearing"): void;
  /** What's been heard so far, to show on screen. */
  onHeard(text: string): void;
  onSaid(text: string): void;
  onReply(reply: "yes" | "no"): void;
  /** "Never mind", or "stop" while it works. */
  onStop(): void;
  /** Started talking, then went quiet without the end phrase. Nothing is sent. */
  onGaveUp(): void;
}
const stops = /^(stop|cancel|never ?mind)$/;
/** Someone may be saying "that's it for today". Wait to hear if more comes. */
const settleMs = 900;
const patienceMs = 30_000;
const nothingMs = 20_000;
/**
 * Firefox holds on to the last word until more is said. After this much quiet, ask for it. Asking makes it
 * deaf for a moment, so it's only soon when the word matters: "that's", and the "it" is missing.
 */
const hangingMs = { soon: 1200, later: 4000 };

/** Decides when a request starts and ends from the words alone. Knows nothing about microphones. */
export class Turn {
  private parts = new Map<number, string>();
  private hearing = false;
  private wanted: Wanted = { kind: "request" };
  /** The result with the wake phrase in it, and how many words to leave out of it. */
  private woke = { id: -1, skip: 0 };
  /** Results up to this one were dealt with. A late correction to them isn't a new request. */
  private spent = -1;
  private latest = -1;
  private settling?: ReturnType<typeof setTimeout>;
  private quiet?: ReturnType<typeof setTimeout>;
  constructor(
    private phrases: Phrases,
    private events: TurnEvents,
  ) {}

  want(wanted: Wanted) {
    const same = wanted.kind === this.wanted.kind;
    this.wanted = wanted;
    if (same) return;
    // Words from before the question can't be the answer to it.
    if (wanted.kind === "approval" || wanted.kind === "answer") this.spent = this.latest;
    if (wanted.kind === "answer" && !this.hearing) this.open(-1, 0);
  }
  /** Whether a phrase we're waiting for seems to be missing its last word. */
  unfinished(text: string) {
    const { start, end, nearly } = this.phrases;
    if (this.hearing) return partway(text, [...end, "never mind"]);
    if (this.wanted.kind === "approval") return true;
    return partway(text, [...start, "never mind"]) || (words(text).length === 1 && partway(text, nearly));
  }
  /** One result from the recogniser. The same id comes again each time it changes its mind. */
  hear(id: number, text: string, final: boolean) {
    this.latest = Math.max(this.latest, id);
    if (id <= this.spent || !text.trim()) return;
    if (!this.hearing) {
      const plain = bare(text),
        at = woken(text, this.phrases);
      if (at >= 0) this.open(id, at);
      else {
        if (!final) return;
        if (stops.test(plain)) this.events.onStop();
        else if (this.wanted.kind === "approval") {
          const reply = replyTo(this.wanted.label, text);
          // The microphone is open to the whole room, so a muttered "okay" isn't enough to delete something.
          if (reply === "no" || (reply && /\b(yes|yeah|yep|yup|confirm|approve|go ahead|do it)\b/.test(plain)))
            this.events.onReply(reply);
        }
        return;
      }
    } else if (id === this.woke.id) {
      // It may have changed its mind about the wake phrase itself.
      const at = woken(text, this.phrases);
      if (at >= 0) this.woke.skip = at;
    }
    this.parts.set(id, text);
    this.wait();
    clearTimeout(this.settling);
    const said = this.said(),
      end = after(said, this.phrases.end, true);
    this.events.onHeard(said);
    if (end >= 0)
      this.settling = setTimeout(() => this.close(unwrap(said, { ...this.phrases, start: [], nearly: [] })), settleMs);
    else if (final && stops.test(bare(said))) {
      this.reset();
      this.events.onStop();
    }
  }
  /** Forget what was being said, without sending it. */
  reset() {
    clearTimeout(this.settling);
    clearTimeout(this.quiet);
    this.spent = this.latest;
    this.parts.clear();
    if (!this.hearing) return;
    this.hearing = false;
    this.events.onHeard("");
    this.events.onState("waiting");
  }
  private open(id: number, skip: number) {
    this.hearing = true;
    this.woke = { id, skip };
    this.parts.clear();
    this.wait();
    this.events.onState("hearing");
  }
  private wait() {
    clearTimeout(this.quiet);
    this.quiet = setTimeout(() => {
      this.reset();
      this.events.onGaveUp();
    }, patienceMs);
  }
  private close(said: string) {
    this.reset();
    if (bare(said)) this.events.onSaid(said);
  }
  private said() {
    return [...this.parts]
      .sort(([a], [b]) => a - b)
      .flatMap(([id, text]) => words(text).slice(id === this.woke.id ? this.woke.skip : 0))
      .join(" ");
  }
}

/**
 * The browser hears phrases well and whole sentences badly, so the request is also recorded for Whisper.
 * It starts over after every sentence that wasn't for us, so nothing from before the wake phrase piles up.
 */
class Tape {
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  constructor(private stream: MediaStream) {
    this.rewind();
  }
  rewind() {
    this.recorder?.stop();
    const chunks: Blob[] = (this.chunks = []);
    try {
      const mime = ["audio/webm;codecs=opus", "audio/mp4"].find(type => MediaRecorder.isTypeSupported(type));
      this.recorder = new MediaRecorder(this.stream, { mimeType: mime, audioBitsPerSecond: 32_000 });
      this.recorder.ondataavailable = event => void chunks.push(event.data);
      this.recorder.start();
    } catch {
      this.recorder = undefined; // The browser's own text is still there.
    }
  }
  /** Everything since the last rewind. */
  async take(): Promise<Blob | undefined> {
    const { recorder, chunks } = this;
    this.recorder = undefined;
    if (!recorder || recorder.state !== "recording") return;
    await new Promise(resolve => {
      recorder.addEventListener("stop", resolve);
      recorder.stop();
    });
    const audio = new Blob(chunks, { type: recorder.mimeType.split(";")[0] });
    return audio.size && audio.size < 1_800_000 ? audio : undefined;
  }
  stop() {
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.recorder = undefined;
    this.chunks.length = 0;
    this.stream.getTracks().forEach(track => track.stop());
  }
}

const kind = () => (globalThis as { SpeechRecognition?: RecogniserKind }).SpeechRecognition;
/** Only a browser that can do it on the device. Older ones would send everything said in the room to a server. */
export const canListen = () => {
  const Recogniser = kind();
  return !!Recogniser && typeof Recogniser.available === "function" && "processLocally" in Recogniser.prototype;
};
const notSetUp = "Your browser didn't get set up for hands-free. Switch it on again to retry.";
const english = () => navigator.languages?.find(language => /^en-/i.test(language)) ?? "en-US";

export interface EarsOptions extends Omit<TurnEvents, "onSaid"> {
  options: HandsFreeOptions;
  /** What the browser made of it, and the recording if there is one. */
  onSaid(text: string, audio?: Blob): void;
  onReady(): void;
  onPreparing(): void;
  /** Been on for a while and not one word came in. It may just be a quiet room. */
  onNothing(): void;
  /** It can't go on. Hands-free is off after this. */
  onProblem(message: string): void;
}
/** Keeps the browser's own speech recognition running, and passes what it hears to a Turn. */
export class Ears {
  readonly turn: Turn;
  private recogniser?: Recogniser;
  private stopped = true;
  private serial = 0;
  private language = "";
  private failures = 0;
  private again?: ReturnType<typeof setTimeout>;
  private run = 0;
  private stream?: MediaStream;
  private tape?: Tape;
  private idle?: ReturnType<typeof setInterval>;
  private nothing?: ReturnType<typeof setTimeout>;
  private heardAt = 0;
  private hanging?: ReturnType<typeof setTimeout>;
  private hearing = false;
  private ready = false;
  constructor(private events: EarsOptions) {
    this.turn = new Turn(phrasesOf(events.options), {
      ...events,
      onState: state => {
        this.hearing = state === "hearing";
        events.onState(state);
      },
      onSaid: async text => {
        const run = this.run,
          audio = await this.tape?.take();
        if (run !== this.run) return;
        this.tape?.rewind();
        events.onSaid(text, audio);
      },
    });
  }
  async start() {
    const run = ++this.run;
    this.stopped = false;
    this.failures = 0;
    this.ready = false;
    this.events.onPreparing();
    try {
      this.language ||= await this.prepare();
    } catch (error) {
      if (run === this.run) this.fail(error instanceof Error ? error.message : "Hands-free isn't working here.");
      return;
    }
    if (run !== this.run) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      if (run === this.run) this.fail(problem(error));
      return;
    }
    if (run !== this.run) return stream.getTracks().forEach(track => track.stop());
    this.stream = stream;
    this.tape = new Tape(stream);
    // In a quiet room nothing gets written down, so nothing would start the recording over.
    this.idle = setInterval(() => {
      if (!this.hearing && Date.now() - this.heardAt > 2000) this.tape?.rewind();
    }, 10_000);
    this.listen();
  }
  stop() {
    this.run++;
    this.stopped = true;
    clearTimeout(this.again);
    clearTimeout(this.hanging);
    clearInterval(this.idle);
    clearTimeout(this.nothing);
    this.tape?.stop();
    this.tape = this.stream = undefined;
    this.turn.reset();
    this.recogniser?.abort();
    this.recogniser = undefined;
  }
  /** Finds a language this device can do by itself. The first time, the browser has to download it. */
  private async prepare() {
    const Recogniser = kind()!;
    for (const language of new Set([this.events.options.language ?? english(), "en-US"])) {
      const options = { langs: [language], processLocally: true };
      const status = await Recogniser.available(options).catch(() => "unavailable");
      if (status === "available") return language;
      if (status === "unavailable") continue;
      if (await Recogniser.install(options).catch(() => false)) return language;
      // They may have said no to the download. Asking again for another language would be rude.
      throw new Error(notSetUp);
    }
    throw new Error("This browser can't listen hands-free. Use the microphone button, or type.");
  }
  private fail(message: string) {
    this.stop();
    this.events.onProblem(message);
  }
  private listen() {
    const recogniser = (this.recogniser = new (kind()!)());
    const first = this.serial,
      begun = Date.now();
    let started = false,
      heard = false;
    recogniser.lang = this.language;
    recogniser.continuous = true;
    recogniser.interimResults = true;
    recogniser.processLocally = true;
    // Some browsers ask for their download here. It isn't ready before this, whatever it said earlier.
    recogniser.addEventListener("start", () => {
      if (recogniser !== this.recogniser || this.stopped) return;
      started = true;
      if (!this.ready) {
        this.events.onReady();
        this.nothing = setTimeout(() => this.events.onNothing(), nothingMs);
      }
      this.ready = true;
    });
    recogniser.addEventListener("result", event => {
      if (recogniser !== this.recogniser) return;
      this.failures = 0;
      heard = true;
      clearTimeout(this.nothing);
      const { results, resultIndex } = event as Results;
      for (let i = resultIndex; i < results.length; i++) {
        this.serial = Math.max(this.serial, first + i + 1);
        this.heardAt = Date.now();
        this.turn.hear(first + i, results[i][0].transcript, results[i].isFinal);
        if (results[i].isFinal && !this.hearing) this.tape?.rewind();
      }
      clearTimeout(this.hanging);
      // The recording carries on meanwhile, so nothing said in between is lost.
      const newest = results[results.length - 1];
      if (newest && !newest.isFinal)
        this.hanging = setTimeout(
          () => recogniser === this.recogniser && recogniser.stop(),
          this.turn.unfinished(newest[0].transcript) ? hangingMs.soon : hangingMs.later,
        );
    });
    recogniser.addEventListener("error", event => {
      if (recogniser !== this.recogniser) return;
      const { error } = event as Event & { error?: string };
      if (error === "not-allowed" || error === "service-not-allowed")
        // The microphone was already allowed by now, so the first time this is about the download.
        this.fail(this.ready ? "The microphone is blocked. Allow it in your browser to go hands-free." : notSetUp);
      else if (error === "audio-capture") this.fail("No microphone found.");
      else if (error === "language-not-supported")
        this.fail("This browser can't listen hands-free in that language yet.");
    });
    // Browsers stop listening every so often. Carry on, unless it can't even start.
    recogniser.addEventListener("end", () => {
      if (recogniser !== this.recogniser || this.stopped) return;
      // It never got going, so somebody or something said no. Trying again would only ask them again.
      if (!started && !this.ready) return this.fail(notSetUp);
      if (Date.now() - begun < 1000 && !heard && ++this.failures > 5)
        return this.fail("Hands-free stopped working. Turn it on again, or use the microphone button.");
      this.again = setTimeout(() => this.listen(), this.failures ? Math.min(2000, 100 * 2 ** this.failures) : 0);
    });
    try {
      recogniser.start(this.stream?.getAudioTracks()[0]);
    } catch {
      this.fail("Hands-free isn't working here. Use the microphone button, or type.");
    }
  }
}

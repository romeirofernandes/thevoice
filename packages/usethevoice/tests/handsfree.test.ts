import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { phrasesOf, Turn, unwrap, type HandsFreeOptions } from "../src/react/handsfree.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
function listen(options?: HandsFreeOptions) {
  const log: string[] = [];
  const turn = new Turn(phrasesOf(options), {
    onState: state => log.push(state),
    onHeard: () => {},
    onSaid: text => log.push(`said: ${text}`),
    onReply: reply => log.push(reply),
    onStop: () => log.push("stop"),
    onGaveUp: () => log.push("gave up"),
  });
  let id = 0;
  return {
    log,
    turn,
    /** Somebody says this, the recogniser writes it down, and they pause for a second. */
    say: (text: string, pause = 1000) => {
      turn.hear(id, text, false);
      turn.hear(id++, text, true);
      vi.advanceTimersByTime(pause);
    },
  };
}
const last = (log: string[]) => log.at(-1);

describe("going hands-free", () => {
  it("waits for the wake phrase, sits through a long think, and sends on the end phrase", () => {
    const { log, say } = listen();
    say("What a nice day for the boys");
    expect(log).toEqual([]);
    say("Hey, voice.");
    say("Add a contact called Priya Nair", 20_000);
    say("She's a designer, that’s it.");
    expect(log).toEqual(["hearing", "waiting", "said: Add a contact called Priya Nair She's a designer"]);
  });
  it("takes it all in one breath", () => {
    const { log, say } = listen();
    say("so hey voice open settings that's it");
    expect(last(log)).toBe("said: open settings");
  });
  it("keeps going when that's it wasn't the end", () => {
    const { log, turn } = listen();
    turn.hear(0, "hey voice add a note saying that's it", false);
    vi.advanceTimersByTime(500);
    turn.hear(0, "hey voice add a note saying that's it for today", true);
    vi.advanceTimersByTime(5000);
    expect(log).toEqual(["hearing"]);
    turn.hear(1, "That's it", true);
    vi.advanceTimersByTime(1000);
    expect(last(log)).toBe("said: add a note saying that's it for today");
  });
  it("copes when the recogniser changes its mind about the wake phrase", () => {
    const { log, turn } = listen();
    turn.hear(0, "Hey hey voice", false);
    turn.hear(0, "He hey voice open settings", true);
    turn.hear(1, "that's it", true);
    vi.advanceTimersByTime(1000);
    turn.hear(1, "that's it.", true);
    expect(last(log)).toBe("said: open settings");
  });
  it("sends nothing when they never finish, change their mind or say nothing", () => {
    const quiet = listen();
    quiet.say("hey voice delete", 31_000);
    expect(quiet.log).toEqual(["hearing", "waiting", "gave up"]);
    const sorry = listen();
    sorry.say("hey voice");
    sorry.say("never mind");
    expect(sorry.log).toEqual(["hearing", "waiting", "stop"]);
    const empty = listen();
    empty.say("hey voice that's it");
    expect(empty.log).toEqual(["hearing", "waiting"]);
  });
  it("only takes a clear yes, and only after the question", () => {
    const { log, turn, say } = listen();
    say("yes");
    turn.hear(50, "yes", false);
    turn.want({ kind: "approval", label: "Delete Sarah Chen" });
    turn.hear(50, "yes", true);
    turn.hear(51, "okay", true);
    turn.hear(52, "yes but delete Bob instead", true);
    turn.hear(53, "yes", false);
    expect(log).toEqual([]);
    turn.hear(53, "yes", true);
    turn.hear(54, "no", true);
    expect(log).toEqual(["yes", "no"]);
  });
  it("listens for an answer without the wake phrase, and stops when told to", () => {
    const { log, turn, say } = listen();
    turn.want({ kind: "answer" });
    say("the one at Johns that's it");
    expect(log).toEqual(["hearing", "waiting", "said: the one at Johns"]);
    turn.want({ kind: "busy" });
    say("stop");
    expect(last(log)).toBe("stop");
  });
  it("takes the phrases off what Whisper wrote", () => {
    const clean = (text: string) => unwrap(text, phrasesOf());
    expect(clean("Hey, Voice. Remove the bath. That’s it.")).toBe("Remove the bath.");
    expect(clean("Remove the bath")).toBe("Remove the bath");
    expect(clean("Hey voice, that's it.")).toBe("");
  });
  it("puts up with a browser that writes the wake phrase a little wrong", () => {
    for (const written of ["Hey boys", "he voice", "his voice", "heavy voice", "hear voice, open settings"]) {
      const { log, say } = listen();
      say(written);
      expect(log).toEqual(["hearing"]);
    }
    const { log, say } = listen();
    say("I said hey boys, it's late");
    say("she has a heavy voice");
    expect(log).toEqual([]);
    // Not when the site picked its own words.
    const own = listen({ start: "ok app" });
    own.say("hey boys");
    expect(own.log).toEqual([]);
  });
  it("takes your own phrases, in any alphabet", () => {
    const { log, say } = listen({ start: ["सुनो", "ok app"], end: "बस" });
    say("सुनो सेटिंग्स खोलो बस");
    say("ok app open settings बस");
    expect(log.filter(line => line.startsWith("said"))).toEqual(["said: सेटिंग्स खोलो", "said: open settings"]);
  });
  it("knows when a phrase is missing its last word, so it's not asked for in the middle of a request", () => {
    const { turn, say } = listen();
    expect(["hey", "he", "so, hey"].map(text => turn.unfinished(text))).toEqual([true, true, true]);
    expect(["what did he", "remove the"].map(text => turn.unfinished(text))).toEqual([false, false]);
    say("Hey voice");
    expect(["remove the bath that's", "never"].map(text => turn.unfinished(text))).toEqual([true, true]);
    expect(["remove the", "hey"].map(text => turn.unfinished(text))).toEqual([false, false]);
  });
});

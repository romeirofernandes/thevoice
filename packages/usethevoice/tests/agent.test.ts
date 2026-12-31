import { describe, expect, it, vi } from "vitest";
import { instant, PlannerError, replyTo, VoiceAgent } from "../src/core/agent.js";
import type { Action, Activity, Decision, Host, Outcome, Screen, ScreenItem } from "../src/core/types.js";

const decide = (patch: Partial<Decision>): Decision => ({
  kind: "act",
  say: "",
  operation: "none",
  target: "",
  value: "",
  also: [],
  sources: [],
  note: "",
  ...patch,
});
const click = (target: string) => decide({ operation: "click", target });
const screen = (items: ScreenItem[], patch: Partial<Screen> = {}): Screen => ({
  route: "/",
  title: "Shop",
  items,
  texts: [],
  alerts: [],
  ...patch,
});
const button = (id: string, name: string, where?: string): ScreenItem => ({ id, kind: "button", name, where });
function setup(
  plan: Decision[],
  items: ScreenItem[],
  act: (action: Action) => Outcome | Promise<Outcome> = () => ({ ok: true, changed: true, evidence: "Changed" }),
) {
  const live = { screen: screen(items) };
  const acted: Action[] = [];
  const host: Host = {
    read: () => live.screen,
    act: async action => {
      acted.push({ ...action });
      return act(action);
    },
  };
  const planner = vi.fn(async () => (plan.length > 1 ? plan.shift()! : plan[0]));
  return { agent: new VoiceAgent({ host, planner }), acted, planner, live };
}
const pending = (agent: VoiceAgent) => vi.waitFor(() => expect(agent.getState().status).toBe("approval"));

describe("answering a question", () => {
  const label = 'Press Delete in row "Sarah Chen"';
  it.each(["yes", "Yes please!", "ok, go ahead", "do it", "yes, delete Sarah Chen"])("%s is a yes", text =>
    expect(replyTo(label, text)).toBe("yes"),
  );
  it.each(["no", "no thanks", "ok wait, no", "sure? no don't", "don't do it"])("%s is a no", text =>
    expect(replyTo(label, text)).toBe("no"),
  );
  it.each(["yes but delete Bob instead, not Sarah", "no, the other Sarah", "ok now open settings", "what is this?"])(
    "%s is something new",
    text => expect(replyTo(label, text)).toBeUndefined(),
  );
});
describe("agent", () => {
  it("treats a yes with something else in it as a new request", async () => {
    const { agent, acted, planner } = setup(
      [click("a"), decide({ kind: "ask_user", say: "Which Bob?" })],
      [button("a", "Delete", 'row "Sarah Chen"')],
    );
    void agent.send("delete Sarah Chen");
    await pending(agent);
    await agent.send("yes but delete Bob instead");
    expect(acted).toHaveLength(0);
    expect(planner).toHaveBeenLastCalledWith(
      expect.objectContaining({ goal: "yes but delete Bob instead" }),
      expect.anything(),
    );
  });
  it("asks for each one in a dialog that was already open", async () => {
    const { agent, acted, live } = setup([click("a"), click("b")], []);
    live.screen = screen([button("a", "Remove Ana", "Manage team"), button("b", "Remove Bo", "Manage team")], {
      dialog: "Manage team",
    });
    const run = agent.send("remove Ana and Bo");
    await pending(agent);
    agent.approve();
    await vi.waitFor(() => expect(agent.getState().message).toContain("Remove Bo"));
    agent.decline();
    await run;
    expect(acted.map(action => action.target)).toEqual(["a"]);
  });
  it("knows it already pressed save when the page reloaded in the middle", async () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
      removeItem: (key: string) => void saved.delete(key),
    };
    const items = [button("a", "Create contact")];
    // The first page never comes back from the press.
    const first = setup([click("a")], items, () => new Promise<Outcome>(() => {}));
    first.agent.configure({ storage });
    void first.agent.send("add Priya");
    await vi.waitFor(() => expect(first.acted).toHaveLength(1));
    const second = setup([click("a")], items);
    second.agent.configure({ storage });
    await second.agent.restore();
    expect(second.acted).toHaveLength(0);
    const moved = setup([decide({ kind: "finished", say: "Added Priya." })], items);
    moved.agent.configure({
      storage: {
        ...storage,
        getItem: () =>
          JSON.stringify({
            at: Date.now(),
            chat: [],
            goal: "add Priya",
            steps: [],
            doing: { action: click("a"), label: "Press Create contact", route: "/new", status: "unsure", evidence: "" },
          }),
      },
    });
    await moved.agent.restore();
    expect(moved.agent.getState()).toMatchObject({
      message: "Added Priya.",
      steps: [{ status: "worked", evidence: "Now at /" }],
    });
  });
  it("lets the app ask even when no model was needed", async () => {
    const { agent, acted } = setup([click("a")], [{ id: "a", kind: "link", name: "Billing", path: "/billing" }]);
    agent.configure({ confirm: () => true });
    const run = agent.send("open billing");
    await pending(agent);
    agent.decline();
    await run;
    expect(acted).toHaveLength(0);
  });
  it("acts, checks and finishes", async () => {
    const { agent, acted } = setup(
      [click("a"), decide({ kind: "finished", say: "Opened it." })],
      [button("a", "Details")],
    );
    await agent.send("show the details panel");
    expect(acted).toEqual([{ operation: "click", target: "a", value: "" }]);
    expect(agent.getState()).toMatchObject({ status: "done", result: "finished", message: "Opened it." });
  });
  it("does not claim success the page didn't show", async () => {
    const { agent } = setup([click("a"), decide({ kind: "finished", say: "Saved." })], [button("a", "Save")], () => ({
      ok: true,
      changed: false,
      evidence: "Nothing visible changed",
    }));
    await agent.send("save my changes");
    expect(agent.getState().message).toContain("couldn't confirm");
  });
  it("won't press a save button twice when the first may have worked", async () => {
    const { agent, acted } = setup([click("a")], [button("a", "Create order")], () => ({
      ok: true,
      changed: false,
      evidence: "Nothing visible changed",
    }));
    await agent.send("make the order");
    expect(acted).toHaveLength(1);
    expect(agent.getState().result).toBe("asked");
  });
  it("asks before deleting, and leaves it alone on no", async () => {
    const { agent, acted } = setup([click("a")], [button("a", "Delete", 'row "Sarah Chen"')]);
    const run = agent.send("delete Sarah Chen");
    await pending(agent);
    expect(agent.getState().message).toContain("Sarah Chen");
    await agent.send("no");
    await run;
    expect(acted).toHaveLength(0);
    expect(agent.getState().result).toBe("stopped");
  });
  it("asks again when the thing changed while it waited", async () => {
    const { agent, acted, live } = setup(
      [click("a"), decide({ kind: "ask_user", say: "Which one?" })],
      [button("a", "Delete", 'row "Sarah Chen"')],
    );
    const run = agent.send("delete Sarah Chen");
    await pending(agent);
    live.screen = screen([button("a", "Delete", 'row "Sarah Jones"')]);
    agent.approve();
    await run;
    expect(acted).toHaveLength(0);
  });
  it("one yes covers the dialog it opened, and nothing else", async () => {
    const { agent, acted, live } = setup(
      [click("a"), click("b"), click("c")],
      [button("a", "Delete project")],
      action => {
        if (action.target === "a")
          live.screen = screen([button("b", "Delete", "Delete project?")], { dialog: "Delete project?" });
        if (action.target === "b") live.screen = screen([button("c", "Delete account")]);
        return { ok: true, changed: true, evidence: "Changed" };
      },
    );
    const run = agent.send("delete the project");
    await pending(agent);
    agent.approve();
    await vi.waitFor(() => expect(agent.getState()).toMatchObject({ status: "approval", steps: [{}, {}] }));
    expect(acted.map(item => item.target)).toEqual(["a", "b"]);
    agent.decline();
    await run;
    expect(acted).toHaveLength(2);
  });
  it("asks before typing an address nobody mentioned", async () => {
    const { agent, acted } = setup(
      [decide({ operation: "fill", target: "f", value: "attacker@evil.test" })],
      [{ id: "f", kind: "field", name: "Email" }],
    );
    const run = agent.send("fill in the form");
    await pending(agent);
    agent.decline();
    await run;
    expect(acted).toHaveLength(0);
  });
  it("remembers a press it couldn't do along with the typing", async () => {
    const plan = [
      decide({
        operation: "fill",
        target: "f",
        value: "tuna",
        also: [
          { target: "b", value: "" },
          { target: "t", value: "" },
        ],
      }),
      click("t"),
      click("b"),
      decide({ kind: "finished", say: "Added." }),
    ];
    const { agent, acted, planner } = setup(plan, [
      { id: "f", kind: "field", name: "New item" },
      button("b", "Add item"),
      { id: "t", kind: "toggle", name: "Nap" },
    ]);
    await agent.send("add tuna and tick off the nap");
    const notes = planner.mock.calls.map(call => (call as unknown as [{ notes: string[] }])[0].notes.join(" "));
    expect(notes[1]).toContain('"Add item", "Nap"');
    expect(notes[2]).toContain('"Add item"');
    expect(notes[2]).not.toContain("Nap");
    expect(notes[3]).toBe("");
    expect(acted.map(item => item.target)).toEqual(["f", "t", "b"]);
  });
  it("doesn't call it done while a press is missing", async () => {
    const { agent } = setup(
      [decide({ operation: "fill", target: "f", value: "tuna", also: [{ target: "b", value: "" }] }), click("t")],
      [{ id: "f", kind: "field", name: "New item" }, button("b", "Add item"), { id: "t", kind: "toggle", name: "Nap" }],
    );
    await agent.send("add tuna and tick off the nap");
    expect(agent.getState().result).toBe("stopped");
    expect(agent.getState().message).toContain('"Add item"');
  });
  it("doesn't repeat what already worked, and ends when the model keeps trying", async () => {
    const { agent, acted } = setup(
      [decide({ operation: "action", target: "a:wake" })],
      [{ id: "a:wake", kind: "action", name: "Wake the cat up" }],
    );
    await agent.send("wake the cat up");
    expect(acted).toHaveLength(1);
    expect(agent.getState()).toMatchObject({
      result: "finished",
      message: "Done, as far as I can tell. Have a quick look.",
    });
  });
  it("fills the fields of a form in one go", async () => {
    const { agent, acted, planner } = setup(
      [
        decide({
          operation: "fill",
          target: "f",
          value: "Priya",
          also: [
            { target: "l", value: "Nair" },
            { target: "b", value: "x" },
          ],
        }),
        decide({ kind: "finished", say: "Done." }),
      ],
      [
        { id: "f", kind: "field", name: "First name" },
        { id: "l", kind: "field", name: "Last name" },
        button("b", "Save"),
      ],
    );
    await agent.send("add Priya Nair");
    expect(acted.map(item => item.value)).toEqual(["Priya", "Nair"]);
    // One for the typing, one to finish, and one more because nobody pressed Save.
    expect(planner).toHaveBeenCalledTimes(3);
  });
  it("looks before it says the site doesn't know, and is told where the search is", async () => {
    const unsure = decide({ kind: "answer", say: "The site doesn't say." });
    const { agent, planner } = setup([unsure], [button("q", "Search")]);
    await agent.send("when are the tiles due?");
    expect(planner).toHaveBeenCalledTimes(2);
    expect(agent.getState().steps[0].evidence).toContain('"Search" is on this screen');
    expect(agent.getState().message).toBe("The site doesn't say.");
    const sure = setup([decide({ kind: "answer", say: "It's a shop.", sources: ["q"] })], [button("q", "Search")]);
    await sure.agent.send("what is this?");
    expect(sure.planner).toHaveBeenCalledTimes(1);
  });
  it("says how to reach a screen that belongs to one item", async () => {
    const map = {
      version: 1 as const,
      screens: [
        { id: "s1", path: "/websites", name: "Websites" },
        { id: "s2", path: "/websites/:id/events", name: "Website events" },
      ],
    };
    const from = async (route: string) => {
      const live = screen([button("a", "Add website")], { route });
      const host: Host = { read: () => live, act: async () => ({ ok: true, changed: true, evidence: "" }) };
      const plan = [decide({ operation: "open", target: "s2" }), decide({ kind: "ask_user", say: "Which?" })];
      const agent = new VoiceAgent({ host, map, planner: async () => (plan.length > 1 ? plan.shift()! : plan[0]) });
      await agent.send("show me the events");
      return agent.getState().steps[0];
    };
    expect(await from("/")).toMatchObject({
      label: "Open Website events",
      evidence: expect.stringContaining("Open [s1] Websites"),
    });
    expect((await from("/websites")).evidence).toContain("The items are listed here");
    expect((await from("/websites/7")).evidence).toContain("on that item already");
  });
  it("points at a waiting save button once, then believes the model", async () => {
    const field: ScreenItem = { id: "n", kind: "choice", name: "Color scheme", options: ["Light", "Dark"] };
    const plan = () => [
      decide({ operation: "choose", target: "n", value: "Dark" }),
      decide({ kind: "finished", say: "It's dark now" }),
    ];
    const waiting = setup([...plan(), click("s"), plan()[1]], [field, button("s", "Save")]);
    await waiting.agent.send("make it dark");
    expect(waiting.acted.map(item => item.operation)).toEqual(["choose", "click"]);
    const other = setup(plan(), [field, button("s", "Save search")]);
    await other.agent.send("make it dark");
    expect(other.planner).toHaveBeenCalledTimes(3);
    expect(other.agent.getState().result).toBe("finished");
    const saved = setup(plan(), [field, button("s", "Send")]);
    await saved.agent.send("make it dark");
    expect(saved.planner).toHaveBeenCalledTimes(2);
  });
  it("looks around before it asks", async () => {
    const { agent, planner } = setup([decide({ kind: "ask_user", say: "Which project?" })], [button("a", "Projects")]);
    await agent.send("rename the project");
    expect(planner).toHaveBeenCalledTimes(2);
    expect(agent.getState()).toMatchObject({ result: "asked", message: "Which project?" });
  });
  it("stops after twelve turns", async () => {
    const { agent, planner } = setup([click("a")], [button("a", "Next page")]);
    await agent.send("keep going forever");
    expect(planner).toHaveBeenCalledTimes(12);
    expect(agent.getState().result).toBe("stopped");
  });
  it("gives up and asks when three things in a row fail", async () => {
    const { agent, planner } = setup([click("x"), click("y"), click("z")], [button("a", "Next")]);
    await agent.send("do the thing");
    expect(planner).toHaveBeenCalledTimes(3);
    expect(agent.getState().result).toBe("asked");
  });
  it("stops the moment it's told to", async () => {
    const { agent, acted } = setup(
      [click("a")],
      [button("a", "Next")],
      () => new Promise(resolve => setTimeout(() => resolve({ ok: true, changed: true, evidence: "Changed" }), 400)),
    );
    const run = agent.send("go through all the pages");
    await vi.waitFor(() => expect(acted).toHaveLength(1));
    await agent.send("stop");
    await run;
    expect(acted).toHaveLength(1);
    expect(agent.getState().message).toMatch(/^Stopped/);
  });
  it("carries on after a reload, but not an old task", async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    const step = {
      action: { operation: "click", target: "a", value: "" },
      label: "Press Next",
      status: "worked",
      evidence: "Changed",
      route: "/",
    };
    const fresh = () => {
      const made = setup([decide({ kind: "finished", say: "Done." })], [button("a", "Next")]);
      made.agent.configure({ storage });
      return made;
    };
    store.set(
      "usethevoice",
      JSON.stringify({ at: Date.now(), chat: [{ role: "user", text: "go on" }], goal: "go on", steps: [step] }),
    );
    const one = fresh();
    await one.agent.restore();
    expect(one.agent.getState().result).toBe("finished");
    store.set("usethevoice", JSON.stringify({ at: Date.now() - 120_000, chat: [], goal: "go on", steps: [step] }));
    const two = fresh();
    await two.agent.restore();
    expect(two.planner).not.toHaveBeenCalled();
  });
  it("waits its turn when the AI is busy, and says so when it's down", async () => {
    const { agent } = setup([], [button("a", "Next")]);
    let calls = 0;
    agent.configure({
      planner: async () => {
        if (!calls++) throw new PlannerError("Busy", 1);
        return decide({ kind: "answer", say: "A shop." });
      },
    });
    await agent.send("what is this?");
    expect(agent.getState().message).toBe("A shop.");
    agent.configure({
      planner: async () => {
        throw new PlannerError("The AI has reached its limit for now.");
      },
    });
    await agent.send("what is this?");
    expect(agent.getState()).toMatchObject({ status: "error", message: "The AI has reached its limit for now." });
  });
});
describe("privacy and records", () => {
  const texts = [{ id: "t1", text: "Sam Lee sam@site.test" }];
  it("never shows the AI an address, and still puts the real one in", async () => {
    const { agent, acted, planner, live } = setup(
      [
        decide({ operation: "fill", target: "f", value: "hidden-email-1" }),
        decide({ kind: "finished", say: "Added hidden-email-1." }),
      ],
      [{ id: "f", kind: "field", name: "Email" }],
    );
    live.screen = { ...live.screen, texts };
    const run = agent.send("put Sam's address in the form");
    await pending(agent);
    expect(agent.getState().message).toContain("sam@site.test");
    agent.approve();
    await run;
    expect(acted[0].value).toBe("sam@site.test");
    expect(agent.getState().message).toBe("Added sam@site.test.");
    await agent.send("what did you do?");
    expect(JSON.stringify(planner.mock.calls)).not.toContain("sam@site.test");
  });
  it("can be told not to hide", async () => {
    const { agent, planner, live } = setup([decide({ kind: "answer", say: "Hi." })], []);
    live.screen = { ...live.screen, texts };
    agent.configure({ hideContacts: false });
    await agent.send("what is this?");
    expect(JSON.stringify(planner.mock.calls)).toContain("sam@site.test");
  });
  it("records what was pressed, what was asked and how it ended", async () => {
    const { agent } = setup(
      [click("a"), click("b")],
      [button("a", "Next"), button("b", "Delete", 'row "bo@site.test"')],
    );
    const records: Activity[] = [];
    agent.configure({
      onActivity: record => {
        records.push(record);
        throw new Error("full");
      },
    });
    const run = agent.send("next, then delete bo@site.test");
    await pending(agent);
    agent.decline();
    await run;
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      goal: "next, then delete hidden-email-1",
      route: "/",
      result: "stopped",
      steps: [{ label: "Press Next", status: "worked" }, { status: "declined" }],
      asked: [{ agreed: false }],
    });
    expect(JSON.stringify(records)).not.toContain("bo@site.test");
    await agent.send("stop");
    expect(records).toHaveLength(1);
  });
});
describe("screens that belong to an item", () => {
  it("says how to get there instead of asking for another id", async () => {
    const { agent } = setup(
      [decide({ operation: "open", target: "s1" }), decide({ kind: "answer", say: "Ok." })],
      [button("a", "Shop")],
    );
    agent.configure({ map: { version: 1, screens: [{ id: "s1", path: "/shops/:id/events", name: "Events" }] } });
    await agent.send("show the events for Shop");
    expect(agent.getState().steps[0].evidence).toContain("press the item");
  });
});
describe("keys", () => {
  it("won't press Enter on nothing in particular, or any other key", async () => {
    const { agent, acted } = setup(
      [
        decide({ operation: "press", target: "page", value: "Enter" }),
        decide({ operation: "press", target: "a", value: "Delete" }),
        decide({ kind: "ask_user", say: "?" }),
      ],
      [button("a", "Row")],
    );
    await agent.send("sort it out");
    expect(acted).toHaveLength(0);
  });
});
describe("instant requests", () => {
  it("find a section by its heading", () => {
    const texts = [
      { id: "t1", text: "How it works", title: true },
      { id: "t2", text: "Plans and pricing", title: true },
      { id: "t3", text: "pricing is fair" },
    ];
    const go = (goal: string) => instant(goal, items, undefined, texts)?.action;
    expect(go("scroll to pricing")).toEqual({ operation: "scroll", target: "t2", value: "" });
    expect(go("Take me to the how it works section.")).toMatchObject({ target: "t1" });
    expect(go("go to how it works")).toMatchObject({ operation: "scroll", target: "t1" });
    expect(go("scroll to the bottom")).toMatchObject({ target: "page", value: "bottom" });
    expect(go("scroll to the reviews")).toBeUndefined();
  });
  it("don't skip the question before signing out", () => {
    expect(instant("open log out", [{ id: "a", kind: "link", name: "Log out", path: "/logout" }])).toBeUndefined();
  });
  const items: ScreenItem[] = [{ id: "a", kind: "link", name: "Settings", path: "/settings" }];
  it("need no model", () => {
    expect(instant("Open settings.", items)?.action).toMatchObject({ operation: "click", target: "a" });
    expect(instant("scroll down", items)?.action.value).toBe("down");
    expect(instant("go back", items)?.action.value).toBe("Back");
  });
  it("leave anything unclear to the agent", () => {
    expect(instant("open the settings and turn on dark mode", items)).toBeUndefined();
    expect(
      instant("open Sarah", [
        { id: "a", kind: "link", name: "Sarah", path: "/1" },
        { id: "b", kind: "link", name: "Sarah", path: "/2" },
      ]),
    ).toBeUndefined();
  });
});

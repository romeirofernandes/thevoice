import type {
  Action,
  Activity,
  AgentState,
  Decision,
  Flow,
  Host,
  MapScreen,
  Outcome,
  Planner,
  Screen,
  ScreenItem,
  ScreenText,
  SiteMap,
  Step,
  Turn,
} from "./types.js";
import { looksLikeQuestion, pickContext, type Context } from "./context.js";
import { clip, noMatch, queryTerms, tidy, words } from "./text.js";
import { Veil } from "./privacy.js";
import { commits, concern, risk } from "./safety.js";

/** Small models forget that most apps can be searched. */
const searchHere = (screen: Screen) => {
  const box = screen.items.find(item => !item.disabled && /\b(search|find)\b/i.test(item.name));
  return box ? ` "${clip(box.name, 60)}" is on this screen.` : "";
};
/** A change was made in a form, and the button that keeps it is still waiting. */
const unsaved = (last: Step, screen: Screen) =>
  ["fill", "choose"].includes(last.action.operation) || / is now (on|off)\b/.test(last.evidence)
    ? screen.items.find(
        item => item.kind === "button" && !item.disabled && /^(save|apply|update)\b.{0,20}$/i.test(item.name),
      )
    : undefined;

export interface AgentOptions {
  host: Host;
  planner: Planner;
  map?: SiteMap;
  flows?: Flow[];
  budget?: number;
  maxSteps?: number;
  /** Decide on your own for named controls. true always asks, false never does. */
  confirm?: (item: ScreenItem, action: Action) => boolean | undefined;
  /** Hide emails, phone numbers, card numbers and keys from the AI. On by default. */
  hideContacts?: boolean;
  /** Told about each request once it's over. */
  onActivity?: (activity: Activity) => void;
  /** Where the task and conversation survive a page reload. Defaults to nothing. */
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
}
/** The AI is busy or unreachable. `retryAfter` is in milliseconds. */
export class PlannerError extends Error {
  constructor(
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
const already = "This already worked earlier. If nothing else is missing, say finished.";
const key = "usethevoice";
const wantsScreen =
  /^\s*(please )?(show( me)?( only| just)?|filter|sort|open|go to|take me to|bring up) (?!how|what|why|when|where|who)/i;
const memoryMs = 30 * 60_000;
const resumeMs = 60_000;
const agrees = new Set("yes yep yeah yup ok okay sure confirm approve do go".split(" "));
const refuses = new Set("no nope nah not don't dont cancel stop wait never nevermind leave".split(" "));
const filler = new Set("it that this please ahead now thanks thank you mind alone hold on the a in".split(" "));
/**
 * What a reply to "Delete Sarah?" means. Only a plain yes or no counts. "Yes, but delete Bob instead"
 * starts with a yes and isn't one, so anything with new words in it is a new request.
 */
export function replyTo(label: string, text: string): "yes" | "no" | undefined {
  const spoken = (from: string) =>
    from
      .toLowerCase()
      .replace(/’/g, "'")
      .match(/[\p{L}\p{N}']+/gu) ?? [];
  const said = spoken(text),
    asked = new Set(spoken(label));
  if (!said.every(word => agrees.has(word) || refuses.has(word) || filler.has(word) || asked.has(word)))
    return undefined;
  if (said.some(word => refuses.has(word))) return "no";
  return said.some(word => agrees.has(word)) ? "yes" : undefined;
}
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });

/** The one heading they can mean, or none when it isn't clear. */
function headingFor(wanted: string, titles: ScreenText[]) {
  const exact = titles.filter(
    item =>
      tidy(item.text)
        .toLowerCase()
        .replace(/[.!?:]+$/, "") === wanted,
  );
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  const terms = words(wanted),
    close = titles.filter(item => {
      const has = new Set(words(item.text));
      return terms.length > 0 && terms.every(term => has.has(term));
    });
  return close.length === 1 ? close[0] : undefined;
}
/** Requests that never need a model. */
export function instant(
  goal: string,
  items: ScreenItem[],
  map?: SiteMap,
  texts: ScreenText[] = [],
): { action: Action; say: string } | undefined {
  const text = goal
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/^(please|can you|could you)\s+/, "");
  const scroll = text.match(
    /^(?:scroll|go|move|page)\s+(?:to\s+(?:the\s+)?)?(up|down|top|bottom)(?:\s+(?:a bit|more|again|please|of the page))?$/,
  );
  if (scroll)
    return {
      action: { operation: "scroll", target: "page", value: scroll[1] },
      say: scroll[1] === "up" || scroll[1] === "down" ? `Scrolled ${scroll[1]}.` : `You're at the ${scroll[1]}.`,
    };
  if (/^(go\s+)?back$/.test(text))
    return { action: { operation: "press", target: "page", value: "Back" }, say: "Went back." };
  const section = text.match(
    /^(?:scroll|go|jump|move|take me|bring me)(?: (?:down|up|back))? to (?:the )?(.+?)(?: (?:section|part|bit))?$/,
  )?.[1];
  const titles = texts.filter(item => item.title);
  // "Scroll to" means this page, even when there's a link with the same name.
  if (section && /^(scroll|jump)\b|\b(section|part|bit)$/.test(text)) {
    const found = headingFor(section, titles);
    if (found)
      return { action: { operation: "scroll", target: found.id, value: "" }, say: `Here's ${clip(found.text, 60)}.` };
  }
  const open = text.match(
    /^(?:open|go to|show me|show|take me to)\s+(?:the\s+)?(.+?)(?:\s+(?:page|screen|section|tab))?$/,
  )?.[1];
  if (!open) return undefined;
  const same = (name: string) => tidy(name).toLowerCase() === open;
  const links = items.filter(item => item.kind === "link" && !item.disabled && same(item.name));
  // "Open log out" is quick to understand and still needs a yes.
  if (links.some(link => risk(link))) return undefined;
  const paths = new Set(links.map(link => link.path));
  if (links.length && paths.size === 1)
    return { action: { operation: "click", target: links[0].id, value: "" }, say: `You're on ${links[0].name}.` };
  const screens = (map?.screens ?? []).filter(screen => !screen.path.includes(":") && same(screen.name));
  if (!screens.length && !links.length && section) {
    const found = titles.filter(item => same(item.text));
    if (found.length === 1)
      return {
        action: { operation: "scroll", target: found[0].id, value: "" },
        say: `Here's ${clip(found[0].text, 60)}.`,
      };
  }
  return screens.length === 1 && !links.length && !risk({ kind: "link", name: screens[0].name, path: screens[0].path })
    ? { action: { operation: "open", target: screens[0].path, value: "" }, say: `You're on ${screens[0].name}.` }
    : undefined;
}

/** Whether a search would show anything new. Data on other screens can't be seen from here. */
function lookedUp(query: string, screen: Screen, map?: SiteMap) {
  const wanted = [...queryTerms(query)].filter(([, weight]) => weight >= 1).map(([word]) => word);
  const found = new Set(
    words(
      [
        ...screen.items.map(item => `${item.name} ${item.where ?? ""}`),
        ...screen.texts.map(text => text.text),
        ...(map?.screens ?? []).map(
          item => `${item.name} ${(item.controls ?? []).map(control => control.name).join(" ")}`,
        ),
        ...(map?.knowledge ?? []).map(note => note.text),
      ].join(" "),
    ),
  );
  return wanted.filter(word => found.has(word)).length * 2 > wanted.length;
}

export class VoiceAgent {
  private state: AgentState = { status: "idle", message: "", goal: "", steps: [], sources: [] };
  private chat: Turn[] = [];
  private listeners = new Set<() => void>();
  private abort?: AbortController;
  private answer?: (approved: boolean) => void;
  /** What the person just said yes to, and the dialog that was open then. Good only for the dialog that press opens. */
  private granted?: { verb: string; dialog?: string };
  /** The step being done right now. If the page reloads in the middle, this is how we know it was pressed. */
  private doing?: Step;
  private veil = new Veil();
  private asked: Activity["asked"] = [];
  private started = { at: 0, route: "" };

  constructor(private options: AgentOptions) {}
  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  configure(options: Partial<AgentOptions>) {
    this.options = { ...this.options, ...options };
  }
  private update(patch: Partial<AgentState>) {
    this.state = { ...this.state, ...patch };
    this.persist();
    for (const listener of this.listeners) listener();
  }
  private get busy() {
    return ["thinking", "acting", "approval"].includes(this.state.status);
  }

  private persist() {
    try {
      const running = this.state.status === "thinking" || this.state.status === "acting";
      this.options.storage?.setItem(
        key,
        JSON.stringify({
          at: Date.now(),
          chat: this.chat,
          ...(running ? { goal: this.state.goal, steps: this.state.steps, doing: this.doing } : {}),
        }),
      );
    } catch {
      /* A full or blocked store only costs memory across reloads. */
    }
  }
  /** Pick up the conversation, and any task a full page load interrupted. */
  async restore() {
    if (this.busy) return;
    let saved: { at: number; chat: Turn[]; goal?: string; steps?: Step[]; doing?: Step };
    try {
      saved = JSON.parse(this.options.storage?.getItem(key) ?? "null");
    } catch {
      return;
    }
    if (!saved || Date.now() - saved.at > memoryMs || !Array.isArray(saved.chat)) return;
    this.chat = saved.chat.slice(-8);
    const steps = [...(saved.steps ?? [])];
    if (saved.doing) {
      const { route } = this.options.host.read(),
        moved = route !== saved.doing.route;
      steps.push({
        ...saved.doing,
        status: moved ? "worked" : "unsure",
        evidence: moved
          ? `Now at ${route}`
          : "The page loaded again right after, so it may have gone through. Check before doing it again.",
      });
    }
    if (saved.goal && steps.length && Date.now() - saved.at < resumeMs) await this.run(saved.goal, steps);
  }
  forget() {
    this.cancel();
    this.chat = [];
    this.veil = new Veil();
    this.state = { status: "idle", message: "", goal: "", steps: [], sources: [] };
    this.options.storage?.removeItem(key);
    for (const listener of this.listeners) listener();
  }

  async send(input: string): Promise<void> {
    const goal = tidy(input).slice(0, 1000);
    if (!goal) return;
    if (this.state.status === "approval") {
      const reply = replyTo(this.state.pending?.label ?? "", goal);
      if (reply) return reply === "yes" ? this.approve() : this.decline();
    }
    if (/^(stop|cancel|never ?mind)[.!]?$/i.test(goal)) return this.cancel();
    // A new request replaces the old one, so "no, the other one" works mid-task.
    const interrupted = this.busy ? this.state.goal : "";
    if (interrupted) this.cancel();
    this.remember("user", goal);
    await this.run(goal, []);
  }
  approve() {
    const answer = this.answer;
    this.answer = undefined;
    answer?.(true);
  }
  decline() {
    const answer = this.answer;
    this.answer = undefined;
    answer?.(false);
  }
  cancel() {
    if (!this.busy) return;
    this.abort?.abort(new DOMException("Stopped", "AbortError"));
    this.answer = undefined;
    const did = this.state.steps.filter(step => step.status === "worked").length;
    this.finish("stopped", did ? "Stopped. What I'd already done is still there." : "Stopped.");
  }
  private remember(role: Turn["role"], text: string) {
    this.chat = [...this.chat, { role, text: clip(text, 400) }].slice(-8);
  }
  private finish(result: NonNullable<AgentState["result"]>, message: string, extra: Partial<AgentState> = {}) {
    const did = this.state.steps
      .filter(step => step.status === "worked" && step.action.operation !== "look_up")
      .map(step => step.label);
    this.remember("assistant", did.length ? `${message} (did: ${did.slice(-5).join("; ")})` : message);
    this.update({ status: "done", result, message, pending: undefined, ...extra });
    this.report(result);
  }
  private report(result: Activity["result"]) {
    const { goal, steps } = this.state;
    // Even what they typed is hidden here: a log outlives the request.
    const hide = (text: string) => clip(new Veil().hide(text), 300);
    try {
      this.options.onActivity?.({
        goal: hide(goal),
        route: hide(this.started.route.split(/[?#]/)[0]),
        result,
        steps: steps
          .filter(step => step.action.operation !== "look_up")
          .map(step => ({ label: hide(step.label), status: step.status })),
        asked: this.asked.map(item => ({ ...item, label: hide(item.label) })),
        ms: Date.now() - this.started.at,
      });
    } catch {
      /* A broken log must not break the task. */
    }
  }

  private async plan(input: Parameters<Planner>[0], signal: AbortSignal): Promise<Decision> {
    if (this.options.hideContacts === false) return this.call(input, signal);
    const said = [input.goal, ...input.chat.filter(turn => turn.role === "user").map(turn => turn.text)].join(" ");
    const hide = (text: string) => this.veil.hide(text, said),
      show = (text: string) => this.veil.show(text);
    const decision = await this.call(
      {
        ...input,
        context: hide(input.context),
        steps: input.steps.map(hide),
        notes: input.notes.map(hide),
        chat: input.chat.map(turn => (turn.role === "user" ? turn : { ...turn, text: hide(turn.text) })),
      },
      signal,
    );
    return {
      ...decision,
      say: show(decision.say),
      value: show(decision.value),
      also: decision.also.map(other => ({ ...other, value: show(other.value) })),
      note: show(decision.note),
    };
  }
  private async call(input: Parameters<Planner>[0], signal: AbortSignal): Promise<Decision> {
    let waited = 0;
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.options.planner(input, signal);
      } catch (error) {
        signal.throwIfAborted();
        const asked = error instanceof PlannerError ? error.retryAfter : 600;
        // Come back a little later each time, so many open pages don't all return at once.
        const pause = asked === undefined ? Infinity : asked + Math.min(attempt, 4) * 400 + Math.random() * 300;
        if (waited + pause > 75_000 || (!(error instanceof PlannerError) && attempt >= 2)) throw error;
        waited += pause;
        if (pause > 2000) this.update({ message: "The AI is busy. Holding your place…" });
        await wait(pause, signal);
      }
    }
  }

  private async run(goal: string, earlier: Step[]) {
    const abort = (this.abort = new AbortController());
    const { signal } = abort;
    const { host, map, flows } = this.options;
    const steps = [...earlier];
    const lookUps: string[] = [];
    const notes: string[] = [];
    /** Presses it asked for along with some typing. Only typing goes together, so these are still owed. */
    const owed = new Map<string, string>();
    let nudged = false,
      reminded = false;
    this.granted = undefined;
    this.doing = undefined;
    this.asked = [];
    this.started = { at: Date.now(), route: host.read().route };
    this.update({
      status: "thinking",
      message: "Thinking…",
      goal,
      steps,
      sources: [],
      result: undefined,
      trace: undefined,
      pending: undefined,
    });
    const record = (step: Step) => {
      steps.push(step);
      this.update({ steps: [...steps] });
    };
    try {
      const first = host.read(),
        quick = earlier.length ? undefined : instant(goal, first.items, map, first.texts);
      const pressed = quick && first.items.find(item => item.id === quick.action.target);
      // An app that wants to be asked about this one still gets asked.
      if (quick && !(pressed && this.options.confirm?.(pressed, quick.action))) {
        const outcome = await host.act(quick.action, signal);
        signal.throwIfAborted();
        this.finish(outcome.ok ? "finished" : "stopped", outcome.ok ? quick.say : outcome.evidence);
        return;
      }
      const limit = this.options.maxSteps ?? 12;
      for (let turns = steps.length; turns < limit; turns++) {
        signal.throwIfAborted();
        const screen = host.read();
        for (const id of owed.keys()) if (!screen.items.some(item => item.id === id)) owed.delete(id);
        const context = pickContext({
          goal,
          screen,
          map,
          flows,
          steps,
          chat: this.chat.slice(0, -1),
          lookUps,
          budget: this.options.budget,
        });
        this.update({
          status: "thinking",
          trace: context.trace,
          message: steps.length ? "Checking what changed…" : "Thinking…",
        });
        const decision = await this.plan(
          {
            now: new Date().toLocaleString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }),
            goal,
            context: context.text,
            notes: owed.size
              ? [
                  ...notes.slice(-5),
                  clip(
                    `Not pressed yet, only typing can go together: ${[...owed.values()].map(name => `"${clip(name, 40)}"`).join(", ")}. Press them one at a time.`,
                    200,
                  ),
                ]
              : notes,
            chat: this.chat.slice(0, -1).slice(-6),
            steps: steps.map((step, i) => clip(`${i + 1}. ${step.label}: ${step.status}. ${step.evidence}`, 260)),
          },
          signal,
        );
        signal.throwIfAborted();
        const note = clip(tidy(decision.note), 200);
        if (note && !notes.includes(note)) {
          notes.push(note);
          if (notes.length > 6) notes.shift();
        }

        // Asking is the easy way out. Make it look again once before it bothers the person.
        const looked = steps.some(step => step.status === "worked");
        if (decision.kind === "ask_user" && !nudged && !(looksLikeQuestion(goal) && looked)) {
          nudged = true;
          record({
            action: { operation: "look_up", target: "", value: "" },
            label: `Wanted to ask "${clip(decision.say, 120)}"`,
            route: screen.route,
            status: "failed",
            evidence: `Not asked yet. Try the likeliest reading, or find out on the site.${searchHere(screen)} Ask again only if nothing here can tell you, or if two things match equally well.`,
          });
          continue;
        }
        // "Show me only the open ones" wants the page to change, not a list read out.
        if (decision.kind === "answer" && !steps.length && wantsScreen.test(goal)) {
          record({
            action: { operation: "look_up", target: "", value: "" },
            label: "Wanted to answer in words",
            route: screen.route,
            status: "failed",
            evidence:
              "They want this on the screen, not read out. A short preview here isn't it: open the screen that lists them all and press its filter, or search there. Answer only if the site has no way to.",
          });
          continue;
        }
        // "The site doesn't say", from somebody who has only seen the first page.
        if (decision.kind === "answer" && !steps.length && !decision.sources.some(id => context.ids.has(id))) {
          record({
            action: { operation: "look_up", target: "", value: "" },
            label: "Wanted to answer without a source",
            route: screen.route,
            status: "failed",
            evidence: `Nothing listed here backs that up. If they mean something of their own, like a task or an order, open the screen that has it.${searchHere(screen)} If this site keeps nothing like that, say so.`,
          });
          continue;
        }
        if (decision.kind !== "act") {
          const sources = decision.sources
            .filter(id => context.ids.has(id))
            .slice(0, 3)
            .map(id => {
              const target = context.targets.get(id) as MapScreen | ScreenItem | undefined;
              const text = screen.texts.find(item => item.id === id);
              return {
                id,
                label: target?.name ?? text?.heading ?? clip(text?.text ?? "Site notes", 60),
                path: target?.path,
              };
            });
          if (decision.kind === "finished") {
            const last = steps.filter(step => step.action.operation !== "look_up").at(-1);
            // The model may be sure. We only are when the page showed it.
            if (last?.status === "failed")
              return this.finish("stopped", "I couldn't finish that. The last step didn't work.");
            const save = last?.status === "worked" && !reminded && unsaved(last, screen);
            if (save) {
              reminded = true;
              record({
                action: { operation: "look_up", target: "", value: "" },
                label: "Wanted to finish",
                route: screen.route,
                status: "failed",
                evidence: `"${save.name}" is showing and wasn't pressed after that change. Press it if it saves the change. If it belongs to something else, finish.`,
              });
              continue;
            }
            if (last?.status === "unsure")
              return this.finish("finished", `${decision.say} I couldn't confirm the last step, so have a quick look.`);
            return this.finish("finished", decision.say || "Done.");
          }
          return this.finish(
            decision.kind === "answer" ? "answered" : decision.kind === "ask_user" ? "asked" : "off_topic",
            decision.say,
            { sources: decision.kind === "answer" ? sources : [] },
          );
        }

        const first: Action = {
          operation: decision.operation === "none" ? "look_up" : decision.operation,
          target: decision.target,
          value: decision.value,
        };
        // Fields of one form can be filled in one go. Each is still checked on its own.
        const also: Action[] =
          first.operation === "fill"
            ? decision.also
                .filter(
                  other =>
                    other.target !== first.target &&
                    (context.targets.get(other.target) as ScreenItem | undefined)?.kind === "field",
                )
                .map(other => ({ operation: "fill", ...other }))
            : [];
        if (first.operation === "look_up") {
          const query = tidy(first.value || first.target).slice(0, 120);
          const repeated = !query || lookUps.includes(query) || lookUps.length >= 3;
          if (!repeated) lookUps.push(query);
          record({
            action: first,
            label: `Looked for "${query}"`,
            route: screen.route,
            status: repeated ? "failed" : "worked",
            evidence: repeated
              ? "Already searched. Open the screen it belongs to and use the search box there."
              : lookedUp(query, screen, map)
                ? "Closest matches are now listed. If none is what you need, it's on another screen, often the page of the person or thing it's about. Open that."
                : "Not on this screen. look_up only sees this screen and the list of screens. Open the screen that would list it, then type the name in its search box.",
          });
        } else
          for (const action of [first, ...also]) {
            if (
              !(await this.perform({
                action,
                flagged: decision.risky === true,
                goal,
                screen,
                context,
                steps,
                record,
                signal,
              }))
            )
              return;
            if (steps.at(-1)?.status !== "worked") break;
          }
        if (first.operation === "fill")
          for (const other of decision.also) {
            const item = context.targets.get(other.target);
            if (item && "kind" in item && item.kind !== "field" && !item.disabled) owed.set(item.id, item.name);
          }
        for (const step of steps) if (step.status === "worked") owed.delete(step.action.target);
        const looping = steps.filter(step => step.evidence.startsWith(already)).length >= 2;
        if (looping && steps.some(step => step.evidence.endsWith(noMatch)))
          return this.finish("asked", "I searched for that and couldn't find it. Is the name right?");
        if (looping && owed.size)
          return this.finish(
            "stopped",
            `I got part of the way, but I didn't press "${[...owed.values()][0]}". Can you press it, or ask me again?`,
          );
        if (looping) return this.finish("finished", "Done, as far as I can tell. Have a quick look.");
        if (this.stuck(steps)) return this.giveUp(steps);
      }
      this.finish("stopped", `That took more than ${limit} steps, so I stopped. Try asking for a smaller part of it.`);
    } catch (error) {
      if (signal.aborted) return;
      this.update({
        status: "error",
        result: "stopped",
        pending: undefined,
        message: error instanceof PlannerError ? error.message : "Something went wrong. Try again.",
      });
      this.report("error");
    }
  }
  /** Checks one action, asks if it's risky, does it and records what the page showed. False when the person said no. */
  private async perform({
    action,
    flagged,
    goal,
    screen,
    context,
    steps,
    record,
    signal,
  }: {
    action: Action;
    flagged: boolean;
    goal: string;
    screen: Screen;
    context: Context;
    steps: Step[];
    record: (step: Step) => void;
    signal: AbortSignal;
  }) {
    const { host } = this.options;
    const target = context.targets.get(action.target);
    // A screen from the map opens by its path. A link on the page is pressed like a person would.
    if (target && !("kind" in target)) {
      action.operation = "open";
      action.target = target.path;
    } else if (target && action.operation === "open") action.operation = "click";
    const item = target && "kind" in target ? target : undefined;
    const section = action.operation === "scroll" ? screen.texts.find(text => text.id === action.target) : undefined;
    const known = section
      ? context.ids.has(section.id)
      : item
        ? context.ids.has(item.id)
        : target || (["page", ""].includes(action.target) && ["scroll", "press"].includes(action.operation));
    const place = item?.where ? ` in ${clip(item.where, 50)}` : "";
    const label =
      this.describe(
        action,
        target?.name ??
          section?.text ??
          (action.target === "page"
            ? "page"
            : (this.options.map?.screens.find(other => other.id === action.target)?.name ??
              "something that isn't here")),
      ) + place;
    const refuse = (evidence: string) => record({ action, label, status: "failed", evidence, route: screen.route });
    if (!known) {
      refuse(
        context.ids.has(action.target)
          ? this.wayTo(action.target, screen)
          : "That control isn't on this screen. Pick an id from the list.",
      );
    }
    // Enter with no field named goes to whatever has the focus, which could be anything.
    else if (
      action.operation === "press" &&
      !(action.value === "Enter" ? item : ["Escape", "Back"].includes(action.value))
    ) {
      refuse("Only Enter in a field, Escape and Back can be pressed.");
    }
    // Saying "wake up" twice does nothing, and pressing a switch twice undoes it.
    else if (this.repeats(action, item, label, screen, steps)) {
      record({
        action: { operation: "look_up", target: "", value: "" },
        label,
        status: "failed",
        evidence: already,
        route: screen.route,
      });
    } else if (item?.disabled) {
      refuse(
        "It is disabled. Either there is nothing to save, so the change is already in, or a required field is empty. Never fill one in just to turn it on.",
      );
    } else if (steps.some(step => step.status === "unsure" && item && commits(item.name) && step.label === label)) {
      refuse("Already pressed, and it may have gone through. Not pressing it twice.");
    } else if (
      steps.slice(-3).filter(step => step.label === label && step.route === screen.route && step.status !== "worked")
        .length >= 2
    ) {
      refuse("Tried twice without effect. Try another way.");
    } else {
      const said = [goal, ...this.chat.filter(turn => turn.role === "user").map(turn => turn.text)].join(" ");
      const forced = item && this.options.confirm?.(item, action);
      const worry =
        forced === false
          ? undefined
          : (concern(action, item, said, flagged) ??
            (forced ? { verb: "run", reason: "This app asks before doing this." } : undefined));
      // "Delete" opens "Are you sure?" with another Delete in it. One yes is enough for both, and for nothing after.
      const covered =
        worry &&
        worry.verb !== "enter" &&
        this.granted?.verb === worry.verb &&
        screen.dialog &&
        screen.dialog !== this.granted.dialog &&
        item?.where?.includes(screen.dialog);
      if (worry && !covered) {
        const agreed = await this.ask(label, worry.reason, signal, worry.unsure);
        this.asked.push({ label, agreed });
        if (!agreed) {
          record({ action, label, status: "declined", evidence: "The person said no.", route: screen.route });
          this.finish("stopped", "Okay, I left that alone.");
          return false;
        }
        // The page may have moved on while we waited. Only act on the same thing they agreed to.
        const fresh = host.read().items.find(other => other.id === action.target);
        if (item && (!fresh || fresh.name !== item.name || fresh.where !== item.where)) {
          refuse("The page changed after they agreed. Look again and ask again.");
          return true;
        }
      }
      this.granted = worry && { verb: worry.verb, dialog: screen.dialog };
      this.doing = { action, label, route: screen.route, status: "unsure", evidence: "" };
      this.update({ status: "acting", message: `${label}…`, pending: undefined });
      let outcome: Outcome;
      try {
        outcome = await host.act(action, signal);
      } catch (error) {
        signal.throwIfAborted();
        outcome = { ok: false, changed: false, evidence: error instanceof Error ? error.message : "It didn't work." };
      }
      signal.throwIfAborted();
      this.doing = undefined;
      record({
        action,
        label,
        route: screen.route,
        status: !outcome.ok ? "failed" : outcome.changed ? "worked" : "unsure",
        evidence: clip(outcome.evidence, 220),
      });
    }
    return true;
  }
  /** "/websites/:id/events" can't be opened without knowing which website, but the list before it can. */
  private wayTo(id: string, screen: Screen) {
    const screens = this.options.map?.screens ?? [],
      path = screens.find(item => item.id === id)?.path ?? "",
      here = screen.route.split(/[?#]/)[0];
    const list = screens
      .filter(item => !item.path.includes(":") && item.path !== "/" && path.startsWith(`${item.path}/`))
      .sort((a, b) => b.path.length - a.path.length)[0];
    const start = "That screen belongs to one item, so it can't be opened by itself.";
    if (list?.path === here)
      return `${start} The items are listed here: press the one they mean, then go on from there.`;
    if (list && here.startsWith(`${list.path}/`))
      return `${start} You may be on that item already: use what's listed under CURRENT SCREEN.`;
    return `${start} Open ${list ? `[${list.id}] ${list.name}` : "the list it's in"}, press the item, and go on from there.`;
  }
  private repeats(action: Action, item: ScreenItem | undefined, label: string, screen: Screen, steps: Step[]) {
    if (
      !["fill", "choose", "action"].includes(action.operation) &&
      item?.kind !== "toggle" &&
      !(item && ["send", "pay"].includes(risk(item) ?? ""))
    )
      return false;
    const before = steps
      .map(step => step.status === "worked" && step.label === label && step.action.value === action.value)
      .lastIndexOf(true);
    // After going somewhere else and back, typing the same search again is fair.
    return before >= 0 && steps.slice(before).every(step => step.route === screen.route);
  }
  private stuck(steps: Step[]) {
    return steps.length >= 3 && steps.slice(-3).every(step => step.status === "failed" || step.status === "unsure");
  }
  private giveUp(steps: Step[]) {
    const last = steps.at(-1)!;
    this.finish(
      "asked",
      `I got stuck on "${last.label}". ${last.evidence} Can you tell me more, or do that part yourself?`,
    );
  }
  private describe(action: Action, name: string) {
    const value = clip(action.value, 60);
    switch (action.operation) {
      case "fill":
        return `Type "${value}" in ${name}`;
      case "choose":
        return `Choose "${value}" in ${name}`;
      case "open":
        return `Open ${name}`;
      case "scroll":
        return name && name !== "page" ? `Scroll to ${clip(name, 60)}` : `Scroll ${value || "down"}`;
      case "press":
        return `Press ${value}${name && name !== "page" ? ` in ${name}` : ""}`;
      case "action":
        return name;
      default:
        return `Press ${name}`;
    }
  }
  private ask(label: string, reason: string, signal: AbortSignal, unsure?: boolean) {
    return new Promise<boolean>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      this.answer = resolve;
      this.update({
        status: "approval",
        message: `${label}? ${reason}`,
        pending: { label, reason, ...(unsure ? { unsure } : {}) },
      });
    });
  }
}

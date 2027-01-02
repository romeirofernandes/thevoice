// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { browserHost, type BrowserHostOptions } from "../src/react/host.js";
import type { Operation } from "../src/core/types.js";

const signal = new AbortController().signal;
// The test runner's window isn't the one jsdom checks for, so events go without it.
for (const name of ["MouseEvent", "PointerEvent"] as const) {
  const Real = globalThis[name];
  vi.stubGlobal(
    name,
    class extends Real {
      constructor(type: string, init?: MouseEventInit) {
        super(type, { ...init, view: null });
      }
    },
  );
}
/** jsdom draws nothing, so everything that isn't display: none counts as drawn. */
beforeEach(() => {
  Element.prototype.getClientRects = function (this: Element) {
    for (let node: Element | null = this; node; node = node.parentElement)
      if (getComputedStyle(node).display === "none") return [] as unknown as DOMRectList;
    return [{}] as unknown as DOMRectList;
  };
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
function show(html: string, options?: BrowserHostOptions) {
  document.body.innerHTML = html;
  const host = browserHost(options),
    find = (name: string) => host.read().items.find(item => item.name === name);
  return {
    host,
    find,
    names: () => host.read().items.map(item => item.name),
    act: (operation: Operation, name: string, value = "") =>
      host.act({ operation, target: name === "page" ? "page" : find(name)!.id, value }, signal),
  };
}
const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

describe("reading the page", () => {
  it('gives the real date behind "in 2 months"', () => {
    const text = (html: string) => show(`<p>${html}</p>`).host.read().texts[0].text;
    expect(text(`Due <time datetime="2027-03-14">in 2 months</time>`)).toBe("Due in 2 months (14 Mar 2027)");
    expect(text(`<time datetime="2027-03-14T12:00:00">in 2 months</time>`)).toContain("14 Mar 2027");
    // Already on the page, or not a date at all.
    expect(text(`<time datetime="2027-03-14">14 March</time>`)).toBe("14 March");
    expect(text(`<time datetime="PT2H">2 hours</time>`)).toBe("2 hours");
    expect(text(`<time datetime="2027-99-99T00:00">soon</time>`)).toBe("soon");
  });
  it("notices when a button only turns the page dark", async () => {
    document.documentElement.className = "font-light";
    const { act } = show(`<button>Dark</button>`);
    document.querySelector("button")!.onclick = () => document.documentElement.classList.toggle("dark");
    expect(await act("click", "Dark")).toMatchObject({ ok: true, changed: true, evidence: "The page is dark now" });
    expect(await act("click", "Dark")).toMatchObject({ changed: true, evidence: "The page is light now" });
    document.documentElement.className = "";
    document.querySelector("button")!.onclick = () => (document.body.style.backgroundColor = "rgb(10, 10, 12)");
    expect((await act("click", "Dark")).evidence).toBe("The page is dark now");
    document.body.removeAttribute("style");
  });
  it("names each button and the row it's in", () => {
    const { host } = show(
      `<table><tr><td>Sarah Chen</td><td><button>Delete</button></td></tr><tr><td>Tom Baker</td><td><button>Delete</button></td></tr></table>`,
    );
    expect(host.read().items.map(item => item.where)).toEqual([
      expect.stringContaining("Sarah Chen"),
      expect.stringContaining("Tom Baker"),
    ]);
  });
  it("never reads passwords, cards or anything marked private", () => {
    const { host, names } = show(
      `<label>Password <input type="password" value="hunter2"></label><label>Card number <input value="4242"></label><p data-voice-private>Balance 900</p><div class="billing"><button>Refund</button></div><button>Next</button>`,
      { exclude: ".billing" },
    );
    expect(names()).toEqual(["Next"]);
    expect(JSON.stringify(host.read())).not.toMatch(/hunter2|4242|900|Refund/);
  });
  it("only says whether a field is filled, not with what", () => {
    const { host } = show(`<label>Nickname <input value="Pip"></label>`);
    expect(host.read().items[0]).toMatchObject({ name: "Nickname", state: "filled" });
    expect(JSON.stringify(host.read())).not.toContain("Pip");
  });
  it("leaves out words nobody can see", () => {
    const { host, names } = show(
      `<ul><li>Sam Lee <span hidden>owes 4000</span><button>Edit<span style="display:none"> and delete</span></button></li><li>Bo</li></ul>`,
    );
    expect(names()).toEqual(["Edit"]);
    expect(JSON.stringify(host.read())).not.toContain("4000");
  });
  it("uses the label right before a field", () => {
    expect(show(`<div><label>First name</label><input><label>Last name</label><input></div>`).names()).toEqual([
      "First name",
      "Last name",
    ]);
  });
  it("reads only the open dialog, unless it's a cookie banner", () => {
    const page = `<main><button>Add contact</button></main>`;
    expect(show(`${page}<div role="dialog" aria-label="New contact"><button>Save</button></div>`).names()).toEqual([
      "Save",
    ]);
    expect(show(`${page}<div role="dialog" aria-label="Cookie consent"><button>Accept</button></div>`).names()).toEqual(
      ["Add contact", "Accept"],
    );
  });
  it("knows a button in a disabled form is off", () => {
    expect(show(`<fieldset disabled><button>Pay now</button></fieldset>`).find("Pay now")?.disabled).toBe(true);
  });
});
describe("using the page", () => {
  it("types in a way the app notices", async () => {
    const { act } = show(`<label>Name <input id="a"></label>`),
      heard = vi.fn();
    get("a").addEventListener("input", heard);
    expect(await act("fill", "Name", "Priya")).toMatchObject({ ok: true, changed: true });
    expect(get<HTMLInputElement>("a").value).toBe("Priya");
    expect(heard).toHaveBeenCalled();
  });
  it("says so when a press changed nothing", async () => {
    expect(await show(`<button>Save</button>`).act("click", "Save")).toMatchObject({
      changed: false,
      evidence: "Nothing visible changed",
    });
  });
  it("picks from the list it opened, not from another one with the same words", async () => {
    const { act } = show(
      `<div role="radiogroup"><div role="radio" id="wrong">High</div></div><button id="open" role="combobox" aria-label="Status" aria-expanded="false" aria-controls="list"></button><div id="list" role="listbox" hidden><div role="option" id="right">High</div></div>`,
    );
    const pressed: string[] = [];
    get("open").addEventListener("click", () => {
      get("list").hidden = false;
      get("open").setAttribute("aria-expanded", "true");
    });
    for (const id of ["wrong", "right"]) get(id).addEventListener("click", () => pressed.push(id));
    await act("choose", "Status", "High");
    expect(pressed).toEqual(["right"]);
  });
  it("won't choose an option that's switched off", async () => {
    const { act } = show(
      `<label>Plan <select id="plan"><option>Free</option><option disabled>Enterprise</option></select></label>`,
    );
    await expect(act("choose", "Plan", "Enterprise")).rejects.toThrow("No option called");
    expect(get<HTMLSelectElement>("plan").value).toBe("Free");
  });
  it("sends a form with Enter from a small field, not from a big one", async () => {
    const { act } = show(
        `<form id="form"><label>Title <input></label><label>Comment <textarea></textarea></label><button>Post</button></form>`,
      ),
      sent = vi.fn((event: Event) => event.preventDefault());
    get("form").addEventListener("submit", sent);
    await act("press", "Comment", "Enter");
    expect(sent).not.toHaveBeenCalled();
    await act("press", "Title", "Enter");
    expect(sent).toHaveBeenCalledOnce();
  });
  it("never sends a key to its own panel or to a private field", async () => {
    for (const box of [
      `<div data-usethevoice><input id="own"></div>`,
      `<div data-voice-private><input id="own" type="password"></div>`,
    ]) {
      const { act } = show(`<button>Save</button>${box}`),
        heard = vi.fn(),
        page = vi.fn();
      get("own").addEventListener("keydown", heard);
      document.addEventListener("keydown", page, { once: true });
      get("own").focus();
      await act("press", "page", "Escape");
      expect(heard).not.toHaveBeenCalled();
      expect(page).toHaveBeenCalled();
    }
  });
});

describe("apps that aren't React", () => {
  it("wakes a search box that only listens for keys", async () => {
    const { act } = show(`<input type="search" aria-label="Search" id="q"><ul id="list"></ul>`);
    get("q").addEventListener("keyup", () => (get("list").innerHTML = "<li>Order the tiles</li>"));
    expect((await act("fill", "Search", "tiles")).evidence).toContain('The list now shows "Order the tiles"');
  });
  it("says so when a search finds more than one", async () => {
    const { act } = show(`<input type="search" aria-label="Search" id="q"><div id="list"></div>`);
    get("q").addEventListener(
      "input",
      () =>
        (get("list").innerHTML = `<a href="/1">Iris Kuhn at Johns LLC</a> <a href="/2">Iris Park at Funk Group</a>`),
    );
    const { evidence } = await act("fill", "Search", "Iris");
    expect(evidence).toBe('Typed it. 2 on the list match: "Iris Kuhn at Johns LLC", "Iris Park at Funk Group"');
  });
  it("says what turned up after a choice", async () => {
    const { act } = show(
      `<label>Color scheme <select id="c"><option>Light</option><option>Dark</option></select></label><div id="bar"></div>`,
    );
    get("c").addEventListener("change", () => (get("bar").innerHTML = "<button>Save</button>"));
    expect((await act("choose", "Color scheme", "Dark")).evidence).toBe(
      'Chose Dark. Appeared: Save. Color scheme is now "Dark"',
    );
  });
  it("keeps a small group of words together", () => {
    const { host } = show(`<div><a href="/5">Order the tiles</a><div>Due in 2 months</div></div>`);
    expect(host.read().texts[0].text).toBe("Order the tiles Due in 2 months");
  });
  it("doesn't read the whole page as one text because of a loose link", () => {
    const long = "The budget is 4000. ".repeat(15).trim();
    const { host } = show(
      `<div><a href="#main">Skip to content</a>Beta <div><h1>Kitchen</h1><p>${long}</p></div><nav><a href="/a">Away</a></nav></div>`,
    );
    expect(host.read().texts.map(text => text.text)).toEqual(["Skip to content", "Beta", "Kitchen", long]);
  });
});

import { expect, it } from "vitest";
import { looksLikeQuestion, pickContext, route } from "../src/core/context.js";
import { concern, risk, unfamiliar } from "../src/core/safety.js";
import type { Screen, SiteMap } from "../src/core/types.js";

const map: SiteMap = {
  version: 1,
  screens: [
    { id: "s1", path: "/", name: "Home", links: ["/team"] },
    {
      id: "s2",
      path: "/team",
      name: "Team",
      links: ["/team/:id"],
      controls: [{ kind: "button", name: "Invite member" }],
    },
    { id: "s3", path: "/team/:id", name: "Team details", controls: [{ kind: "button", name: "Change role" }] },
    { id: "s4", path: "/billing", name: "Billing", controls: [{ kind: "button", name: "Upgrade plan" }] },
  ],
  knowledge: [{ id: "k1", text: "Acme costs 9 dollars a month." }],
};
const busy: Screen = {
  route: "/",
  title: "Acme",
  alerts: [],
  texts: [{ id: "t1", text: "The all-in-one platform for modern teams" }],
  items: Array.from({ length: 300 }, (_, i) => ({
    id: `e${i}`,
    kind: "button" as const,
    name: i === 250 ? "Edit" : "Open",
    where: `row "Person ${i}${i === 250 ? " Sarah Chen" : ""}"`,
  })),
};

it("stays inside its budget and keeps what the request needs", () => {
  const context = pickContext({ goal: "edit Sarah Chen", screen: busy, map, budget: 900 });
  expect(context.trace.used).toBeLessThanOrEqual(900);
  expect(context.ids.has("e250")).toBe(true);
  expect(context.trace.considered).toBeGreaterThan(300);
  expect(context.text).toContain("less relevant controls not listed");
});
it("gives questions the site notes and actions the controls", () => {
  expect(pickContext({ goal: "how much does it cost?", screen: busy, map, budget: 600 }).ids.has("k1")).toBe(true);
  expect(pickContext({ goal: "invite a member", screen: busy, map, budget: 600 }).text).toContain("Invite member");
});
it("knows the way to a screen that needs an item picked first", () => {
  expect(route(map, "/", map.screens[2]).map(stop => stop.id)).toContain("s2");
});
it("tells questions from requests", () => {
  expect(["what is this", "how much is it?", "is it free?", "tell me what you do"].every(looksLikeQuestion)).toBe(true);
  expect(["add a contact", "can you delete this"].some(looksLikeQuestion)).toBe(false);
});
it("knows what is risky", () => {
  const button = (name: string) => risk({ kind: "button", name });
  expect([button("Delete"), button("Send invite"), button("Pay now"), button("Revoke key")].every(Boolean)).toBe(true);
  expect(
    [button("Save"), button("Remove filter"), button("Roles"), risk({ kind: "field", name: "Email" })].some(Boolean),
  ).toBe(false);
});
it("notices details the person never gave", () => {
  expect(unfamiliar("me@acme.test", "add me@acme.test")).toBeUndefined();
  expect(unfamiliar("x@evil.test", "add me@acme.test")).toBe("x@evil.test");
  expect(
    concern(
      { operation: "fill", target: "a", value: "https://evil.test" },
      { id: "a", kind: "field", name: "Website" },
      "fill it in",
    ),
  ).toBeTruthy();
});
it("lists a button's label once, as a button", () => {
  const screen: Screen = {
    route: "/",
    title: "Acme",
    alerts: [],
    texts: [
      { id: "t359", text: "Delete" },
      { id: "t2", text: "Last seen today" },
    ],
    items: [{ id: "e332", kind: "button", name: "Delete" }],
  };
  const { text } = pickContext({ goal: "delete this", screen });
  expect(text).toContain('[e332] button "Delete"');
  expect(text).not.toContain("t359");
  expect(text).toContain("Last seen today");
});
it("asks before picking a risky option from a menu", () => {
  const menu = { id: "e1", kind: "button" as const, name: "task actions" };
  expect(concern({ operation: "choose", target: "e1", value: "Delete" }, menu, "tidy up")).toMatchObject({
    verb: "delete",
  });
  expect(
    concern({ operation: "choose", target: "e1", value: "Mark as done" }, menu, "mark it as done"),
  ).toBeUndefined();
  expect(concern({ operation: "choose", target: "e1", value: "Mark as done" }, menu, "tidy up")).toMatchObject({
    unsure: true,
  });
});

it("answers from a list whose names are all links", () => {
  const names = ["Order the tiles", "Call the electrician", "Paint the cabinets"];
  const context = pickContext({
    goal: "what's left to do for the kitchen?",
    map,
    screen: {
      route: "/projects/3",
      title: "Kitchen",
      alerts: [],
      texts: names.map((text, i) => ({ id: `t${i}`, text })),
      items: names.map((name, i) => ({ id: `e${i}`, kind: "link" as const, name, path: `/tasks/${i}` })),
    },
  });
  for (const name of names) expect(context.text).toContain(name);
});

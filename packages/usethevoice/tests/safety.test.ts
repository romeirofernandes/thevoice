import { describe, expect, it } from "vitest";
import { concern, harmless, risk } from "../src/core/safety.js";
import type { ScreenItem } from "../src/core/types.js";

const item = (name: string, patch: Partial<ScreenItem> = {}): ScreenItem => ({
  id: "a",
  kind: "button",
  name,
  ...patch,
});
const press = (name: string, said = "do it", patch: Partial<ScreenItem> = {}, flagged = false) =>
  concern({ operation: "click", target: "a", value: "" }, item(name, patch), said, flagged);

describe("asking first", () => {
  it.each([
    ["Supprimer", "delete"],
    ["Löschen", "delete"],
    ["Eliminar proyecto", "delete"],
    ["削除", "delete"],
    ["ファイルを削除する", "delete"],
    ["删除", "delete"],
    ["삭제", "delete"],
    ["Удалить", "delete"],
    ["हटाएं", "delete"],
    ["حذف", "delete"],
    ["Envoyer", "send"],
    ["Enviar mensaje", "send"],
    ["Bezahlen", "pay"],
    ["Cerrar sesión", "sign out of"],
    ["Approve", "approve"],
    ["Cancel subscription", "cancel"],
    ["Check out", "pay"],
    ["Save and send", "send"],
    ["Create & publish", "send"],
  ])("knows what %s does", (name, verb) => {
    // Even when they asked for it by name.
    expect(press(name, name)).toMatchObject({ verb });
  });
  it.each([
    "Save",
    "Open menu",
    "Add contact",
    "Cancel",
    "Next",
    "14",
    "Enregistrer",
    "Guardar cambios",
    "保存",
    "Switch to dark theme",
    "Apply filters",
    "Open Refund policy",
    "Sort by role",
    "Save email",
    "New post",
  ])("lets %s through", name => {
    expect(press(name)).toBeUndefined();
  });
  it.each(["Clear all filters", "Reset search", "Remove filter", "Filter by admin", "Clear selection"])(
    "knows %s only changes the view",
    name => {
      expect(press(name)).toBeUndefined();
    },
  );
  it.each([
    "Remove selection",
    "Archive selection",
    "Publish selection",
    "Remove saved search",
    "Erase search history",
  ])("asks about %s", name => {
    expect(press(name)).toBeDefined();
  });
  it("asks before a switch changes who can see something", () => {
    for (const name of ["Public", "Visible to everyone", "Allow anyone with the link"])
      expect(press(name, "do it", { kind: "toggle" })).toMatchObject({ verb: "change access to" });
  });
  it("asks before a key or account number from the page is typed anywhere", () => {
    const type = (value: string, said: string) =>
      concern({ operation: "fill", target: "a", value }, item("Comment", { kind: "field" }), said);
    expect(type("sk-abcdefghijklmnopqrstuv", "add a comment")).toMatchObject({ verb: "enter" });
    expect(type("sk-abcdefghijklmnopqrstuv", "add sk-abcdefghijklmnopqrstuv as a comment")).toBeUndefined();
  });
  it("asks about a button it doesn't know, unless they named it", () => {
    expect(press("Recalculate", "tidy this up")).toMatchObject({ unsure: true });
    expect(press("Recalculate", "recalculate the totals")).toBeUndefined();
    expect(press("Oppdater alle", "fix it")).toMatchObject({ unsure: true });
    expect(press("⚡", "go")).toMatchObject({ unsure: true });
  });
  it("lets the model add a question but never remove one", () => {
    expect(press("Recalculate", "recalculate the totals", {}, true)).toMatchObject({ verb: "run" });
    expect(press("Delete", "delete it", {}, false)).toMatchObject({ verb: "delete" });
    expect(press("Save", "save it", {}, true)).toBeUndefined();
  });
  it("reads OK by the box it's in", () => {
    expect(press("OK", "yes", { where: "Delete this project?" })).toMatchObject({ verb: "delete" });
    expect(press("OK", "yes", { where: "Saved" })).toBeUndefined();
    expect(press("Yes", "go on", { where: 'row "Delete me"' })).toMatchObject({ unsure: true });
  });
  it("asks about links that do something, and follows the rest", () => {
    const link = (name: string, path: string) => risk(item(name, { kind: "link", path }));
    expect(link("Log out", "/session/end")).toBe("sign out of");
    expect(link("Bye", "/auth/logout")).toBe("sign out of");
    expect(link("Remove", "/items/3/delete")).toBe("delete");
    for (const [name, path] of [
      ["Billing", "/billing"],
      ["Send feedback", "/feedback"],
      ["How to delete a project", "/help/deleting"],
      ["Checkout", "/checkout"],
      ["Blogout news", "/blogouts"],
    ])
      expect(link(name!, path!)).toBeUndefined();
    expect(concern({ operation: "open", target: "/logout", value: "" }, undefined, "open it")).toMatchObject({
      verb: "sign out of",
    });
  });
  it("treats Enter as the button it presses", () => {
    const enter = (patch: Partial<ScreenItem>, said = "say hi to the team") =>
      concern({ operation: "press", target: "a", value: "Enter" }, item("Message", { kind: "field", ...patch }), said);
    expect(enter({ submits: "Send" })).toMatchObject({ verb: "send" });
    expect(enter({})).toMatchObject({ unsure: true });
    expect(enter({ name: "Search" })).toBeUndefined();
    expect(enter({ name: "New task", submits: "Add" })).toBeUndefined();
  });
  it("knows tabs, menus and days only change the view", () => {
    expect(harmless(item("Archive", { view: true }))).toBe(true);
    expect(harmless(item("Workspace", { opens: true }))).toBe(true);
    expect(harmless(item("Delete", { opens: true }))).toBe(false);
  });
});

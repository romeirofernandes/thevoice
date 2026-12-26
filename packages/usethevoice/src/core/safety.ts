import type { Action, ScreenItem } from "./types.js";

const verbs: [RegExp, string][] = [
  [/\b(delete|remove|destroy|erase|trash|wipe|discard|purge|reset|clear all|empty)\b/i, "delete"],
  [/\b(send|invite|publish|post|share|reply|broadcast|notify|email)\b/i, "send"],
  [/\b(pay|buy|purchase|checkout|check out|place order|subscribe|upgrade|donate|transfer|withdraw|refund)\b/i, "pay"],
  [/\b(permission|role|admin|owner|revoke|grant|access|api key|token|deactivate|disable|suspend|ban)\b/i, "change access to"],
  [/\b(log ?out|sign ?out)\b/i, "sign out of"],
];
/** Fields such as "Email" or "Role" are only risky when acted on by a button or a choice. */
export function risk(item: Pick<ScreenItem, "name" | "kind" | "risky">): string | undefined {
  if (item.risky === false || item.kind === "field" || item.kind === "link") return undefined;
  // Clearing a filter or a search only changes the view.
  if (/\b(filters?|sort(ing)?|search|selection)\b/i.test(item.name) && !/\b(delete|send|pay)\b/i.test(item.name)) return undefined;
  const label = item.name;
  for (const [pattern, verb] of verbs) {
    if (!pattern.test(label)) continue;
    // Opening a picker or a tab called "Roles" changes nothing. Choosing a role does.
    if (verb === "change access to" && item.kind === "button" && !/\b(revoke|grant|deactivate|disable|suspend|ban|make|remove|change|set)\b/i.test(label)) continue;
    return verb;
  }
  return item.risky ? "run" : undefined;
}
const contact = /[\w.+-]+@[\w-]+\.[\w.-]+|\b(?:https?:\/\/|www\.)\S+|\+?\d[\d\s().-]{7,}\d/gi;
/** An email, link or phone number the person never said may have come from text planted on the page. */
export function unfamiliar(value: string, said: string): string | undefined {
  const plain = said.toLowerCase().replace(/\s+/g, "");
  return (value.match(contact) ?? []).find(found => !plain.includes(found.toLowerCase().replace(/\s+/g, "")));
}
export interface Concern { verb: string; reason: string }
export function concern(action: Action, item: ScreenItem | undefined, said: string): Concern | undefined {
  if (action.operation === "fill" || action.operation === "choose") {
    const found = unfamiliar(action.value, said);
    if (found) return { verb: "enter", reason: `You didn't mention “${found}”.` };
  }
  if (!item || !["click", "choose", "action", "press"].includes(action.operation)) return undefined;
  // Picking "Delete" from a menu is as final as pressing a Delete button.
  const verb = risk(item) ?? (action.operation === "choose" ? risk({ kind: "option", name: action.value }) : undefined);
  return verb ? { verb, reason: verb === "delete" ? "This may not be reversible." : "This affects more than this page." } : undefined;
}
/** Pressing these twice could create or send something twice. */
export const commits = (name: string) => /\b(save|create|add|submit|send|invite|pay|buy|order|delete|remove|confirm|publish|post|book|register)\b/i.test(name);

const stop = new Set(
  "a an and are as at be but by can could did do does for from had has have how i if in into is it its me my of on or our please so that the their them then there these this to us was we were what when where which who will with would you your".split(
    " ",
  ),
);
/** Words people and interfaces use for the same thing. */
const groups = [
  ["add", "new", "create", "make", "start"],
  ["delete", "remove", "erase", "trash"],
  ["edit", "update", "change", "rename", "modify"],
  ["person", "people", "contact", "user", "member", "customer"],
  ["setting", "preference", "config", "option"],
  ["save", "submit", "confirm", "done", "apply"],
  ["search", "find", "filter", "look"],
  ["price", "cost", "plan", "billing", "pay"],
  ["login", "signin", "account"],
  ["note", "comment", "message"],
  ["website", "site", "domain"],
];
const synonyms = new Map<string, Set<string>>();
export function stem(word: string) {
  if (word.length > 4) {
    if (word.endsWith("ies")) return word.slice(0, -3) + "y";
    if (/(sses|shes|ches|xes)$/.test(word)) return word.slice(0, -2);
    if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3).replace(/([^aeiouls])\1$/, "$1");
    if (word.endsWith("ed") && word.length > 5) return word.slice(0, -2).replace(/([^aeiouls])\1$/, "$1");
  }
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}
for (const group of groups) {
  const stems = group.map(stem);
  for (const word of stems) synonyms.set(word, new Set([...(synonyms.get(word) ?? []), ...stems]));
}
export function words(text: string): string[] {
  return (
    text
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
    .filter(word => !stop.has(word))
    .map(stem);
}
/** Request words at full weight, their synonyms at half. */
export function queryTerms(text: string, weight = 1) {
  const terms = new Map<string, number>();
  for (const word of words(text)) {
    terms.set(word, Math.max(terms.get(word) ?? 0, weight));
    for (const other of synonyms.get(word) ?? [])
      if (other !== word) terms.set(other, Math.max(terms.get(other) ?? 0, weight * 0.5));
  }
  return terms;
}
/** Rarer words count for more, measured over the candidates themselves. */
export function rarity(documents: string[][]) {
  const seen = new Map<string, number>();
  for (const document of documents) for (const word of new Set(document)) seen.set(word, (seen.get(word) ?? 0) + 1);
  return (word: string) => Math.log(1 + documents.length / (1 + (seen.get(word) ?? 0)));
}
/** A cautious estimate. Interface text tokenizes worse than prose. */
export const tokens = (text: string) => Math.ceil(text.length / 3.6);
/** Shortens a text. Half an email or phone number can't be recognised and hidden later, so those go whole. */
export function clip(text: string, length: number) {
  if (text.length <= length) return text;
  const kept = text.slice(0, length - 1),
    last = kept.slice(kept.lastIndexOf(" ") + 1);
  const whole = /^[^/]*@/.test(last)
    ? kept.slice(0, kept.length - last.length)
    : /^[+\d().-]+$/.test(last)
      ? kept.replace(/[+(]?\d[\d\s().-]*$/, "")
      : kept;
  return whole.trimEnd() + "…";
}
export const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

/** What a search box reports when nothing on the page has the words typed. */
export const noMatch =
  "Nothing on screen matches it. It may be misheard: try only the first three or four letters of one word";

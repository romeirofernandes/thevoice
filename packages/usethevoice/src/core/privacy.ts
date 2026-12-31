const luhn = (digits: string) =>
  [...digits].reverse().reduce((sum, digit, i) => {
    const n = Number(digit) * (i % 2 ? 2 : 1);
    return sum + (n > 9 ? n - 9 : n);
  }, 0) %
    10 ===
  0;
const digits = (text: string) => text.replace(/\D/g, "");
/** What gets hidden, and how sure we are about it. */
const kinds: [string, RegExp, ((found: string) => boolean)?][] = [
  ["email", /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu],
  [
    "key",
    /\b(?:sk|pk|rk|gsk|ghp|gho|github_pat|xox[abprs]|AKIA|AIza)[-_]?[\w-]{16,}|\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+/g,
  ],
  ["account", /\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){3,7}(?: ?[A-Z\d]{1,3})?\b/g],
  ["card", /\b\d(?:[ -]?\d){12,18}\b/g, found => luhn(digits(found))],
  ["id", /\b\d{3}-\d{2}-\d{4}\b/g],
  // Dates, prices and big numbers with spaces in them aren't phone numbers.
  [
    "phone",
    /(?<![\w.,-])(?:\+\d[\d ().-]{6,}\d|\(\d{2,5}\)[\d .-]{5,}\d|\d{2,5}(?:[ .-]\d{2,5}){2,4}|\d{3,5}[ .-]\d{5,8}|\d{10})(?![\w-]|[.,]\d)/g,
    found => {
      const count = digits(found).length;
      return (
        count >= 8 &&
        count <= 15 &&
        !/^\d{4}[-. ]\d{1,2}[-. ]\d{1,2}|^\d{1,2}[-. ]\d{1,2}[-. ]\d{4}|^\d{1,3}( \d{3})+$/.test(found)
      );
    },
  ],
];
/** Every contact detail, number or key in a text. */
export const personal = (text: string) =>
  kinds.flatMap(([, pattern, sure]) => (text.match(pattern) ?? []).filter(found => !sure || sure(found)));
/**
 * Swaps contact details for stand-ins before anything leaves the browser, and swaps them back in the reply.
 * The model can still move "hidden-email-1" into a field without ever learning what it is.
 */
export class Veil {
  private stand = new Map<string, string>();
  private real = new Map<string, string>();
  /** `said` is the person's own words. What they told us themselves is theirs to share. */
  hide(text: string, said = ""): string {
    const known = said.toLowerCase();
    for (const [kind, pattern, sure] of kinds)
      text = text.replace(pattern, found => {
        if ((sure && !sure(found)) || known.includes(found.toLowerCase())) return found;
        const old = this.stand.get(found);
        if (old) return old;
        const name = `hidden-${kind}-${this.stand.size + 1}`;
        this.stand.set(found, name);
        this.real.set(name, found);
        return name;
      });
    return text;
  }
  show(text: string): string {
    return this.real.size
      ? text.replace(/hidden-[a-z]+-\d+/gi, name => this.real.get(name.toLowerCase()) ?? name)
      : text;
  }
}

import { useMemo } from "react";
import { useVoice, type Trace } from "usethevoice";
import sample from "./sample.json";

const names: Record<string, string> = { item: "Controls", text: "Text", knowledge: "Site notes", screen: "Other screens", flow: "Known tasks" };
/** One request, taken apart. Shows a recorded one until you make your own. */
export function Receipt() {
  const { state } = useVoice();
  const mine = !!state.trace;
  const trace = state.trace ?? sample.trace as Trace, goal = mine ? state.goal : sample.goal;
  // About four characters to a token. Close enough to compare.
  const whole = useMemo(() => mine ? Math.round(document.documentElement.outerHTML.length / 4) : sample.whole, [mine, state.goal]);
  const kinds = Object.entries(trace.parts.reduce<Record<string, { count: number; tokens: number }>>((all, part) => { const kind = all[part.kind] ??= { count: 0, tokens: 0 }; kind.count++; kind.tokens += part.tokens; return all; }, {})).sort((a, b) => b[1].tokens - a[1].tokens);
  const most = Math.max(1, ...kinds.map(([, kind]) => kind.tokens));
  const picked = trace.parts.filter(part => part.why === "matches the request" && part.kind !== "knowledge" && part.label.length > 3).sort((a, b) => Number(b.kind === "item") - Number(a.kind === "item")).slice(0, 3);
  return <figure className="receipt" data-usethevoice="">
    <figcaption>{mine ? "Your last request" : sample.label}</figcaption>
    <blockquote>{goal}</blockquote>
    <p className="count"><strong>{trace.used.toLocaleString("en")}</strong> tokens sent. The whole page is about {(Math.round(whole / 100) * 100).toLocaleString("en")}.</p>
    <ul className="bars">{kinds.map(([kind, value]) => <li key={kind}><span>{names[kind] ?? kind}</span><i><b style={{ transform: `scaleX(${value.tokens / most})` }} /></i><span className="number">{value.tokens.toLocaleString("en")}</span></li>)}</ul>
    {picked.length > 0 && <><h3>What matched</h3><ul className="why">{picked.map((part, i) => <li key={i}>{part.label.length > 70 ? `${part.label.slice(0, 68).trimEnd()}…` : part.label}</li>)}</ul></>}
  </figure>;
}

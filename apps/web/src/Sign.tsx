import { useCallback } from "react";
import { useVoice } from "usethevoice";
import { Painted } from "./Painted.js";
import { wood } from "./props.js";

const requests = ["What is this, no fluff?", "Add tuna and tick off the nap", "Remove the bath", "Wake the cat up"];
/** A signpost. Each plank is something to say. */
export function Sign() {
  const voice = useVoice();
  const busy = ["thinking", "acting", "approval"].includes(voice.state.status);
  // Hidden from the assistant. These are for people, not things on the site.
  return <div className="sign" data-usethevoice="">
    <div className="post"><Painted paint={useCallback((c, w, h) => wood(c, w, h, { seed: 3, upright: true }), [])} /></div>
    <ul>{requests.map((text, i) => <li key={text}><button type="button" className="plank" disabled={busy} onClick={() => voice.send(text)}><Plank seed={i + 4} /><span>{text}</span></button></li>)}</ul>
  </div>;
}
function Plank({ seed }: { seed: number }) {
  return <Painted bleed={4} paint={useCallback((c, w, h) => wood(c, w, h, { seed, point: 26, nails: [[34, h * 0.3], [35, h * 0.68]] }), [seed])} />;
}

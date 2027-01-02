import { useEffect, useState } from "react";
import { VoiceProvider, type SiteMap } from "usethevoice";
import map from "../voice.map.json";
import { Sounds } from "./Sounds.js";
import { Dock, useNote } from "./Talk.js";

/** The same button as on the front page, so you can ask the docs. */
export function DocsTalk() {
  return (
    <Sounds>
      <VoiceProvider map={map as SiteMap} handsFree>
        <Button />
      </VoiceProvider>
    </Sounds>
  );
}
function Button() {
  const { note, resting } = useNote();
  const [end, setEnd] = useState(false);
  useEffect(() => {
    const bottom = new IntersectionObserver(([entry]) => setEnd(entry.isIntersecting));
    const links = document.querySelector(".ends");
    if (links) bottom.observe(links);
    return () => bottom.disconnect();
  }, []);
  return <Dock shown={!(end && resting)} note={note} />;
}

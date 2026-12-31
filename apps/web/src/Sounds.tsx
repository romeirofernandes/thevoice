import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { VolumeHighIcon, VolumeOffIcon } from "@hugeicons/core-free-icons";
import type { VoiceControls } from "usethevoice";
import { SoundProvider, useSound } from "@/lib/sound";
import { closeSound } from "@/lib/sounds/close";
import { notifySound } from "@/lib/sounds/notify";
import { openSound } from "@/lib/sounds/open";
import { successSound } from "@/lib/sounds/success";
import { toggleOnSound } from "@/lib/sounds/toggle";

const Choice = createContext({ on: true, flip: () => {} });
export const soundsOn = () => {
  try {
    return localStorage.getItem("sounds") !== "off";
  } catch {
    return true;
  }
};
const save = (on: boolean) => {
  try {
    localStorage.setItem("sounds", on ? "on" : "off");
  } catch {
    /* It just won't be remembered. */
  }
};

/** Small sounds for things people do. Nothing plays until they do something, and one button turns them all off. */
export function Sounds({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(soundsOn()), []);
  return (
    <Choice.Provider
      value={{
        on,
        flip: () => {
          setOn(!on);
          save(!on);
        },
      }}
    >
      <SoundProvider enabled={on} volume={0.55}>
        {children}
      </SoundProvider>
    </Choice.Provider>
  );
}
export function Mute() {
  const { on, flip } = useContext(Choice),
    back = useSound(toggleOnSound),
    was = useRef(on);
  useEffect(() => {
    if (on && !was.current) back();
    was.current = on;
  }, [on, back]);
  return (
    <button type="button" className="mute" aria-pressed={!on} aria-label="Mute sounds" onClick={flip}>
      <span className="swap" data-on={!on}>
        <HugeiconsIcon icon={VolumeHighIcon} size={21} />
        <HugeiconsIcon icon={VolumeOffIcon} size={21} />
      </span>
    </button>
  );
}
/** What the assistant is up to, for people who aren't looking at it. */
export function useVoiceSounds({ listening, state }: VoiceControls) {
  const open = useSound(openSound),
    close = useSound(closeSound),
    ask = useSound(notifySound),
    done = useSound(successSound);
  const before = useRef({ listening, status: state.status });
  useEffect(() => {
    const was = before.current,
      now = (before.current = { listening, status: state.status });
    // As the key goes down and not once the microphone is on, so it doesn't record itself.
    if (was.listening === "off" && now.listening === "starting") open();
    if (was.listening === "on" && now.listening !== "on") close();
    if (was.status === now.status || was.status === "idle") return;
    if (now.status === "approval") ask();
    else if (state.result === "finished" && !["thinking", "acting", "approval"].includes(now.status)) done();
  }, [listening, state.status, state.result, open, close, ask, done]);
}

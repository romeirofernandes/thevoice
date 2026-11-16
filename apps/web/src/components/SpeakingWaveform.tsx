// Unified's audio/ui waveform, fed by the voice engine's existing microphone meter.
import { createSource, Waveform } from "@audio-ui/react";
import { useEffect, useState } from "react";

export default function SpeakingWaveform({ level }: { level: number }) {
  const [source] = useState(() => createSource(new Float32Array(1)));
  useEffect(() => {
    source.set(new Float32Array([level * 0.4]));
  }, [level, source]);
  return (
    <Waveform.Root
      levels={source}
      role="img"
      aria-label="Microphone input"
      className="speaking-waveform"
    >
      <Waveform.Canvas mode="scrolling" className="speaking-waveform-canvas" />
    </Waveform.Root>
  );
}

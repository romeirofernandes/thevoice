import { useEffect, useState } from "react";
/** A code-rendered reading of the generated engraving; no animation or network service. */
export function AsciiArt({ source }: { source: string }) {
  const [art, setArt] = useState("");
  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = 180;
      canvas.height = 100;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, 180, 100);
      const { data } = ctx.getImageData(0, 0, 180, 100);
      const chars = " .,:;+=*#%@";
      let result = "";
      for (let y = 0; y < 100; y++) {
        for (let x = 0; x < 180; x++) {
          const i = (y * 180 + x) * 4;
          const value =
            0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          result +=
            chars[
              Math.min(
                chars.length - 1,
                Math.floor((value / 256) * chars.length),
              )
            ];
        }
        result += "\n";
      }
      setArt(result);
    };
    image.src = source;
    return () => {
      cancelled = true;
    };
  }, [source]);
  return (
    <div className="ascii-overlay" aria-hidden="true">
      <pre>{art}</pre>
    </div>
  );
}

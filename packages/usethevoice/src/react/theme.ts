/** Reads the app's own background, text and brand colours so the widget looks like it belongs. */
export function matchHost(element: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const rgb = (color: string): number[] | undefined => {
    if (!context || !color) return undefined;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "#010203";
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const data = [...context.getImageData(0, 0, 1, 1).data];
    return data[3] > 200 ? data.slice(0, 3) : undefined;
  };
  const light = ([r, g, b]: number[]) => {
    const [x, y, z] = [r, g, b].map(value => {
      value /= 255;
      return value <= 0.04 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * x + 0.7152 * y + 0.0722 * z;
  };
  const contrast = (a: number[], b: number[]) => {
    const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const css = (color: number[]) => `rgb(${color.join(" ")})`;
  const update = () => {
    const body = getComputedStyle(document.body),
      html = getComputedStyle(document.documentElement);
    const dark = html.colorScheme.trim() === "dark" || document.documentElement.classList.contains("dark");
    const back = rgb(body.backgroundColor) ?? rgb(html.backgroundColor) ?? (dark ? [20, 20, 22] : [255, 255, 255]);
    let ink = rgb(body.color) ?? [20, 20, 22];
    if (contrast(back, ink) < 4.5) ink = light(back) > 0.4 ? [24, 24, 27] : [250, 250, 250];
    let brand: number[] | undefined;
    // Design systems store colours either whole or as bare numbers for hsl().
    for (const name of ["--primary", "--color-primary", "--brand", "--accent-color", "--mui-palette-primary-main"]) {
      const value = html.getPropertyValue(name).trim() || body.getPropertyValue(name).trim();
      if (!value) continue;
      const color = /^[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%$/.test(value) ? `hsl(${value})` : value;
      if (CSS.supports("color", color)) {
        brand = rgb(color);
        if (brand) break;
      }
    }
    if (!brand || contrast(brand, back) < 1.6) brand = ink;
    const set = (name: string, value: string) => {
      if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
    };
    set("--utv-back", css(back));
    set("--utv-ink", css(ink));
    set("--utv-brand", css(brand));
    set("--utv-on-brand", light(brand) > 0.36 ? "#141416" : "#fff");
    set("--utv-font", body.fontFamily);
  };
  update();
  const observer = new MutationObserver(() => requestAnimationFrame(update));
  for (const node of [document.documentElement, document.body])
    observer.observe(node, { attributes: true, attributeFilter: ["class", "style", "data-theme", "data-mode"] });
  const late = setTimeout(update, 1200);
  return () => {
    observer.disconnect();
    clearTimeout(late);
  };
}

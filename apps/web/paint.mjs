// Paints the still pictures the page starts with, out of the same code that paints the moving ones.
// Run `npm run paint -w @thevoice/web` after changing meadow.ts, side-cat.ts or brush() in field.ts.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { buildSync } from "esbuild";

const code = buildSync({ stdin: { contents: 'export * from "./src/meadow.ts"; export * from "./src/side-cat.ts"; export { brush } from "./src/field.ts";', resolveDir: "." }, bundle: true, format: "iife", globalName: "paint", define: { "import.meta.url": '""' }, write: false }).outputFiles[0].text;
const browser = await chromium.launch(), page = await browser.newPage();
await page.addScriptTag({ content: code });
const pictures = await page.evaluate(() => {
  const out = {}, still = { ear: 0, peek: 0, awake: 0, look: 0, clock: 0 };
  const paper = (width, height, draw) => { const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height; const c = canvas.getContext("2d"); c.imageSmoothingQuality = "high"; draw(c); return canvas; };
  const keep = (name, canvas, quality) => { out[name] = canvas.toDataURL("image/webp", quality); };
  for (const [name, aspect, height, tiny] of [["wide", 2, 900, 40], ["tall", 0.5, 1240, 14]]) {
    const whole = paint.meadowPicture(aspect, height);
    keep(name, whole, 0.6);
    // Shrunk in steps, so it averages the grass instead of picking blades out of it.
    let small = whole;
    while (small.width > tiny * 2) { const from = small; small = paper(from.width >> 1, from.height >> 1, c => c.drawImage(from, 0, 0, from.width >> 1, from.height >> 1)); }
    keep(`tiny-${name}`, paper(tiny, Math.round(tiny / aspect), c => c.drawImage(small, 0, 0, tiny, Math.round(tiny / aspect))), 0.6);
  }
  for (const awake of [false, true]) {
    keep(`cat${awake ? "-awake" : ""}`, paint.catPicture(312, awake), 0.86);
    keep(`cat-side${awake ? "-awake" : ""}`, paper(312, 190, c => { c.scale(0.7, 0.7); c.translate(3, 222); paint.sideCat(c, 1.4, { ...still, awake: awake ? 1 : 0 }, { hang: false }); }), 0.86);
  }
  keep("edge", paper(2400, 180, c => { c.scale(1.5, 1.5); paint.brush(c, 1600, 120, 3); }), 0.8);
  return out;
});
await browser.close();
mkdirSync("src/paint", { recursive: true });
for (const [name, url] of Object.entries(pictures)) {
  const bytes = Buffer.from(url.split(",")[1], "base64");
  if (!name.startsWith("tiny")) writeFileSync(name === "edge" ? "public/edge.webp" : `src/paint/${name}.webp`, bytes);
  console.log(name.padEnd(16), `${(bytes.length / 1024).toFixed(1)} kB`);
}
// Small enough to come with the styles, so there's a meadow on the very first frame.
writeFileSync("src/paint/first.css", `/* Written by paint.mjs. */\n:root { --meadow: url("${pictures["tiny-wide"]}"); --meadow-tall: url("${pictures["tiny-tall"]}"); }\n`);

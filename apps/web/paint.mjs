// Paints the still pictures the page starts with, out of the same code that paints the moving ones.
// Run `npm run paint -w @thevoice/web` after changing favicon.svg, meadow.ts, cats.ts, place.ts or brush() in field.ts.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { buildSync } from "esbuild";

const code = buildSync({
  stdin: {
    contents:
      'export * from "./src/meadow.ts"; export * from "./src/cats.ts"; export * from "./src/place.ts"; export { brush } from "./src/field.ts";',
    resolveDir: ".",
  },
  bundle: true,
  format: "iife",
  globalName: "paint",
  define: { "import.meta.url": '""' },
  write: false,
}).outputFiles[0].text;
const browser = await chromium.launch(),
  page = await browser.newPage();
await page.addScriptTag({ content: code });
const pictures = await page.evaluate(() => {
  const out = {};
  const paper = (width, height, draw) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d");
    c.imageSmoothingQuality = "high";
    draw(c);
    return canvas;
  };
  const keep = (name, canvas, quality) => {
    out[name] = canvas.toDataURL("image/webp", quality);
  };
  for (const [name, aspect, height, tiny, place] of [
    ["wide", 2, 900, 40],
    ["tall", 0.5, 1240, 14],
    ["docs-wide", 2, 900, 40, paint.docsPlace],
    ["docs-tall", 0.62, 1000, 14, paint.docsPlace],
  ]) {
    const whole = paint.meadowPicture(aspect, height, place);
    keep(name, whole, 0.6);
    // Shrunk in steps, so it averages the grass instead of picking blades out of it.
    let small = whole;
    while (small.width > tiny * 2) {
      const from = small;
      small = paper(from.width >> 1, from.height >> 1, c => c.drawImage(from, 0, 0, from.width >> 1, from.height >> 1));
    }
    keep(
      `tiny-${name}`,
      paper(tiny, Math.round(tiny / aspect), c => c.drawImage(small, 0, 0, tiny, Math.round(tiny / aspect))),
      0.6,
    );
  }
  // The crowd. Everyone lies on the same line, near the bottom.
  const pose = (name, draw, x, size, awake = 0) =>
    keep(
      name,
      paper(400, 244, c => {
        c.translate(x, 222);
        c.scale(size, size);
        draw(c, 1.4, { ...paint.asleep, awake }, { hang: false });
      }),
      0.88,
    );
  keep("cat", paint.catPicture(400, false), 0.86);
  pose("cat-side", paint.sideCat, 6, 0.9);
  pose("cat-loaf", paint.loafCat, 196, 1.2);
  pose("cat-curl", paint.curlCat, 200, 1.2);
  pose("cat-flop", paint.flopCat, 192, 1.12);
  pose("cat-up", paint.sitCat, 190, 1, 1);
  keep(
    "edge",
    paper(2400, 180, c => {
      c.scale(1.5, 1.5);
      paint.brush(c, 1600, 120, 3);
    }),
    0.8,
  );
  return out;
});
// The picture a shared link gets. It's mostly seen about 500 pixels wide, so everything on it is big.
const data = (path, type) => `data:${type};base64,${readFileSync(path).toString("base64")}`,
  logo = data("public/favicon.svg", "image/svg+xml");
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.setContent(`<style>
  @font-face { font-family: Chicle; src: url(${data("public/fonts/chicle.woff2", "font/woff2")}); }
  body { margin: 0; height: 630px; overflow: hidden; position: relative; color: #fff9e4; font-family: Chicle; }
  canvas { position: absolute; }
  .shade { position: absolute; inset: 0; background: linear-gradient(100deg, #0c3527d9 6%, #0c352780 32%, #0c352700 50%); }
  .name { position: absolute; left: 60px; top: 48px; display: flex; align-items: center; gap: 18px; font-size: 54px; line-height: 1; }
  h1 { position: absolute; left: 56px; bottom: 48px; margin: 0; font-weight: 400; font-size: 148px; line-height: 0.92; letter-spacing: -0.01em; }
</style><div id="meadow"></div><div class="shade"></div><div class="name"><img src="${logo}" width="72" height="72" alt="">the voice</div><h1>Clicking<br>is a lot<br>of work.</h1>`);
await card.addScriptTag({ content: code });
await card.evaluate(async () => {
  const picture = paint.meadowPicture(2, 1060, { wide: [0.5, 0.5], tall: [0.5, 0.5] });
  picture.style.cssText = "left: -242px; top: -190px";
  document.getElementById("meadow").append(picture);
  await document.fonts.ready;
});
writeFileSync("public/og.jpg", await card.screenshot({ type: "jpeg", quality: 90 }));
// For phones that keep the site on their home screen. They round the corners themselves.
await card.setViewportSize({ width: 180, height: 180 });
await card.setContent(
  `<body style="margin:0;background:#edb82f"><img src="${logo}" width="180" height="180" style="display:block">`,
);
writeFileSync("public/touch.png", await card.screenshot());
await browser.close();
mkdirSync("src/paint", { recursive: true });
for (const [name, url] of Object.entries(pictures)) {
  const bytes = Buffer.from(url.split(",")[1], "base64");
  if (!name.startsWith("tiny")) writeFileSync(name === "edge" ? "public/edge.webp" : `src/paint/${name}.webp`, bytes);
  console.log(name.padEnd(16), `${(bytes.length / 1024).toFixed(1)} kB`);
}
// Small enough to come with the styles, so there's a meadow on the very first frame.
writeFileSync(
  "src/paint/first.css",
  `/* Written by paint.mjs. */\n:root { --meadow: url("${pictures["tiny-wide"]}"); --meadow-tall: url("${pictures["tiny-tall"]}"); --docs: url("${pictures["tiny-docs-wide"]}"); --docs-tall: url("${pictures["tiny-docs-tall"]}"); }\n`,
);

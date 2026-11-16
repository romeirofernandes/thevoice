import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
const art = (await readFile("apps/web/public/art/creation.jpg")).toString(
  "base64",
);
const font = (await readFile("apps/web/public/fonts/latin-0.woff2")).toString(
  "base64",
);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<style>@font-face{font-family:Brand;src:url(data:font/woff2;base64,${font})}*{box-sizing:border-box}body{margin:0;background:#171914;color:#eeece2;font-family:Brand}main{width:1200px;height:630px;position:relative;overflow:hidden;padding:48px 58px}img{position:absolute;inset:120px 0 0;width:1200px;height:510px;object-fit:cover;opacity:.8;mask-image:linear-gradient(transparent,black 18%)}header{position:relative;font-size:28px;font-weight:600;letter-spacing:-1px;display:flex;gap:12px;align-items:center}.mark{display:flex;gap:3px;align-items:center}.mark i{display:block;width:3px;background:#f47c53;border-radius:2px}h1{position:relative;font-size:85px;line-height:1.05;font-weight:500;letter-spacing:-3px;margin:38px 0 0;max-width:1000px}footer{position:absolute;bottom:34px;left:58px;right:58px;display:flex;justify-content:space-between;font-size:18px}b{font-weight:400;color:#f47c53}</style><main><img src="data:image/jpeg;base64,${art}"/><header><span class="mark">${[12, 22, 30, 18, 10].map((h) => `<i style="height:${h}px"></i>`).join("")}</span>the voice<span style="color:#f47c53;margin-left:-12px">.</span></header><h1>a voice for<br>every interface.</h1><footer><span>voice control for React. owned by you.</span><b>open source / MIT</b></footer></main>`,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "apps/web/public/og.png" });
  console.log("Created apps/web/public/og.png (1200 × 630).");
} finally {
  await browser.close();
}

import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderSeoHtml, sitemap, siteOrigin } from "../apps/web/seo";
it("renders crawler-readable pages, absolute sharing metadata and per-route index controls", () => {
  const template = readFileSync("apps/web/index.html", "utf8");
  const home = renderSeoHtml(template, "/", "https://voice.test");
  const docs = renderSeoHtml(template, "/docs", "https://voice.test");
  const demo = renderSeoHtml(template, "/playground", "https://voice.test");
  expect(home).toContain("<title>the voice</title>");
  expect(home).toContain("https://voice.test/og.png");
  expect(home).toContain('href="https://voice.test/"');
  expect(home).toContain(
    "git clone https://github.com/romeirofernandes/thevoice.git",
  );
  expect(docs).toContain('href="https://voice.test/docs"');
  expect(docs).toContain("verifyHostSession");
  expect(demo).toContain("noindex, follow");
  expect(sitemap("https://voice.test")).not.toContain("playground");
  const json = home.match(
    /<script type="application\/ld\+json">([^<]+)<\/script>/,
  )![1];
  expect(JSON.parse(json)).toMatchObject({
    "@type": "SoftwareSourceCode",
    name: "the voice",
  });
  expect(() => siteOrigin("javascript:alert(1)")).toThrow();
});

import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderSeoHtml, sitemap, siteOrigin } from "../apps/web/seo";
it("renders crawler-readable pages, absolute sharing metadata and one indexed page", () => {
  const template = readFileSync("apps/web/index.html", "utf8");
  const home = renderSeoHtml(template, "https://voice.test");
  expect(home).toContain("<title>the voice</title>");
  expect(home).toContain("https://voice.test/og.png");
  expect(home).toContain('href="https://voice.test/"');
  expect(home).toContain(
    "git clone https://github.com/romeirofernandes/thevoice.git",
  );
  expect(home).not.toContain('href="/playground"');
  expect(home).not.toContain("/docs");
  expect(sitemap("https://voice.test").match(/<loc>/g)).toHaveLength(1);
  const json = home.match(
    /<script type="application\/ld\+json">([^<]+)<\/script>/,
  )![1];
  expect(JSON.parse(json)).toMatchObject({
    "@type": "SoftwareSourceCode",
    name: "the voice",
  });
  expect(() => siteOrigin("javascript:alert(1)")).toThrow();
});

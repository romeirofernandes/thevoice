import { test, expect } from "@playwright/test";

test("framework links reach the section smoothly from the landing page and docs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const samples: number[] = [];
    Object.assign(window, { anchorSamples: samples });
    addEventListener("scroll", () => samples.push(scrollY));
  });
  for (const path of ["/", "/docs"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "the framework", exact: true }).click();
    await expect(page).toHaveURL(/\/#how-it-works$/);
    await expect.poll(async () => {
      const box = await page.locator("#how-it-works").boundingBox();
      return Math.abs((box?.y ?? 10000) - 100);
    }).toBeLessThan(5);
    const samples = await page.evaluate(() => (window as Window & { anchorSamples?: number[] }).anchorSamples ?? []);
    const end = samples.at(-1)!;
    expect(samples.filter(y => y > 30 && y < end - 30).length).toBeGreaterThan(3);
  }
});

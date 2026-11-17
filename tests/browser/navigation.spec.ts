import { test, expect } from "@playwright/test";

test("framework links reach the section smoothly from the landing page and docs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // Control animation time rather than requiring a frame rate from CI's software GPU.
  await page.clock.install();
  for (const path of ["/", "/docs"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "the framework", exact: true }).click();
    await expect(page).toHaveURL(/\/#how-it-works$/);
    await page.locator("#how-it-works").waitFor({ state: "attached" });
    await page.clock.runFor(350);
    const halfway = await page.evaluate(() => ({
      scroll: scrollY,
      remaining: document.getElementById("how-it-works")!.getBoundingClientRect().top - 100,
    }));
    expect(halfway.scroll).toBeGreaterThan(30);
    expect(halfway.remaining).toBeGreaterThan(30);
    await page.clock.runFor(1500);
    const box = await page.locator("#how-it-works").boundingBox();
    expect(Math.abs((box?.y ?? 10000) - 100)).toBeLessThan(5);
    await page.clock.resume();
  }
});

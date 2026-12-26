import { test, expect } from "@playwright/test";

test("portable assistant stays compact, voice-only, and follows host theme tokens", async ({ page, context, browserName }) => {
  const modules: string[] = [];
  page.on("request", request => modules.push(request.url()));
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  const reactUrl = modules.find(url => /\/react\.js\?/.test(url));
  const domUrl = modules.find(url => /\/react-dom_client\.js\?/.test(url));
  expect(reactUrl).toBeTruthy(); expect(domUrl).toBeTruthy();
  await page.evaluate(async ({ reactUrl, domUrl, assistantUrl }) => {
    const [React, DOM, { VoiceAssistant }] = await Promise.all([
      import(/* @vite-ignore */ reactUrl!), import(/* @vite-ignore */ domUrl!), import(/* @vite-ignore */ assistantUrl),
    ]);
    const container = document.createElement("div"); document.body.append(container);
    const root = (DOM.default ?? DOM).createRoot(container);
    root.render((React.default ?? React).createElement(VoiceAssistant, {
      spokenReplies: false,
      transcribe: async () => "Scroll down",
      style: { "--tv-bg": "var(--paper)", "--tv-fg": "var(--ink)", "--tv-muted": "var(--muted)", "--tv-line": "var(--line)" },
      options: { policy: "automatic", host: { snapshot: () => ({ route: "/", revision: "1", capabilities: [] }), execute: async () => ({ verified: true }) }, planner: async () => new Promise(resolve => { (window as any).resolveAssistant = () => resolve({ message: "Ready.", steps: [] }); }) },
    }));
  }, { reactUrl, domUrl, assistantUrl: `/@fs/${process.cwd()}/packages/react/src/assistant.tsx` });
  const assistant = page.getByRole("complementary", { name: "Voice assistant", exact: true });
  await expect(assistant).toBeVisible();
  await expect(assistant.locator("input,textarea,select")).toHaveCount(0);
  const box = await assistant.boundingBox(); expect(box!.height).toBeLessThan(110);
  for (const theme of ["dark", "light"]) {
    await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
    const colors = await assistant.evaluate(element => ({ actual: getComputedStyle(element).backgroundColor, expected: getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() }));
    expect(colors.actual).not.toBe("rgba(0, 0, 0, 0)");
    const expectedColor = await page.evaluate(() => { const node = document.createElement("div"); node.style.background = "var(--paper)"; document.body.append(node); const color = getComputedStyle(node).backgroundColor; node.remove(); return color; });
    expect(colors.actual).toBe(expectedColor);
    await expect(assistant.getByRole("button", { name: "Voice settings", exact: true })).toBeVisible();
  }
  await assistant.getByRole("button", { name: "Voice settings", exact: true }).click();
  await expect(assistant.getByRole("combobox", { name: "Activation", exact: true })).toHaveValue("keyboard");
  await expect(assistant.getByRole("combobox", { name: "Recording", exact: true })).toHaveValue("hold");
  await assistant.getByRole("button", { name: "Voice settings", exact: true }).click();
  await expect(assistant.getByRole("combobox", { name: "Activation", exact: true })).toHaveCount(0);
  await page.screenshot({ path: `/tmp/voice-compact-${test.info().project.name}.png` });
  if (browserName === "chromium") {
    await context.grantPermissions(["microphone"]);
    await page.keyboard.down("Alt"); await page.keyboard.down("v");
    await expect(assistant.locator(".tv-waveform")).toBeVisible();
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>(".tv-waveform i")].some(bar => parseFloat(bar.style.height) > 5));
    await page.keyboard.up("v"); await page.keyboard.up("Alt");
    await expect(assistant.getByRole("status").first()).toContainText("Working on it");
    await expect(assistant.locator(".tv-feedback canvas")).toHaveCount(1);
    await page.screenshot({ path: "/tmp/voice-processing-orb.png" });
    await page.waitForFunction(() => (window as any).resolveAssistant);
    await page.evaluate(() => (window as any).resolveAssistant());
    await expect(assistant.locator(".tv-response")).toHaveText("Ready.");
  }
  await page.setViewportSize({ width: 390, height: 640 });
  const mobile = await assistant.boundingBox(); expect(mobile!.x).toBeGreaterThanOrEqual(0); expect(mobile!.x + mobile!.width).toBeLessThanOrEqual(390);
});

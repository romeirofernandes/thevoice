import { expect, test, type Page } from "@playwright/test";

// The page, the agent and the safety checks are real. Only the model's answers are written here.
type Decide = (context: string, steps: string[]) => Record<string, unknown>;
const none = { operation: "none", target: "", value: "", also: [], sources: [], note: "", say: "" };
const find = (context: string, name: RegExp) => context.split("\n").find(line => name.test(line))?.match(/\[(\w+)\]/)?.[1] ?? "missing";
async function answer(page: Page, decide: Decide) {
  const sent: string[] = [];
  await page.route("**/api/voice/**", async route => {
    if (route.request().url().endsWith("/session")) return route.fulfill({ json: { ok: true } });
    const body = route.request().postDataJSON() as { context: string; steps: string[] };
    sent.push(body.context);
    await route.fulfill({ json: { ...none, ...decide(body.context, body.steps) } });
  });
  return sent;
}
const note = (page: Page) => page.locator('.note[data-open="true"]');
const list = (page: Page) => page.locator(".chores");
test.beforeEach(async ({ page }) => { page.on("pageerror", error => { throw error; }); });

test("answers a question", async ({ page }) => {
  await answer(page, () => ({ kind: "answer", say: "A free package that lets people talk to your app." }));
  await page.goto("/");
  await page.getByRole("button", { name: "What is this, no fluff?" }).click();
  await expect(note(page).getByText("A free package that lets people talk to your app.")).toBeVisible();
});
test("fills the form and adds an item", async ({ page }) => {
  await answer(page, (context, steps) => steps.length === 0 ? { kind: "act", operation: "fill", target: find(context, /field.*New item/), value: "Tuna" } : steps.length === 1 ? { kind: "act", operation: "click", target: find(context, /Add item/) } : { kind: "finished", say: "Added tuna." });
  await page.goto("/");
  await page.getByRole("button", { name: /Add tuna/ }).click();
  await expect(list(page).getByText("Tuna", { exact: true })).toBeVisible();
  await expect(note(page).getByText("Added tuna.")).toBeVisible();
  await expect(page.getByText("Your last request")).toBeVisible();
});
test("removes only after a yes", async ({ page }) => {
  await answer(page, (context, steps) => steps.length === 0 ? { kind: "act", operation: "click", target: find(context, /Remove Bath/) } : { kind: "finished", say: "Removed the bath." });
  await page.goto("/");
  const ask = page.getByRole("button", { name: "Remove the bath" });
  await ask.click();
  await note(page).getByRole("button", { name: "No", exact: true }).click();
  await expect(list(page).getByText("Bath", { exact: true })).toBeVisible();
  await ask.click();
  await note(page).getByRole("button", { name: "Yes, do it" }).click();
  await expect(list(page).getByText("Bath", { exact: true })).toHaveCount(0);
});
test("works from the keyboard and closes with Escape", async ({ page }) => {
  await answer(page, () => ({ kind: "answer", say: "It costs nothing." }));
  await page.goto("/");
  await page.getByRole("button", { name: "What is this, no fluff?" }).focus();
  await page.keyboard.press("Enter");
  const field = note(page).getByRole("textbox");
  await field.fill("what does it cost?");
  await field.press("Enter");
  await expect(note(page).getByText("It costs nothing.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(note(page)).toHaveCount(0);
});
test("fits the screen and never sends its own controls", async ({ page }) => {
  const sent = await answer(page, () => ({ kind: "answer", say: "Hello there." }));
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "What is this, no fluff?" }).click();
  await expect(note(page).getByText("Hello there.")).toBeVisible();
  expect(sent[0]).not.toContain("Talk to this page");
});
test("holds still when asked to", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const picture = () => page.locator(".hero canvas").first().evaluate(node => (node as HTMLCanvasElement).toDataURL().length);
  await page.waitForTimeout(600);
  const before = await picture();
  await page.waitForTimeout(500);
  expect(await picture()).toBe(before);
});
test("shows what each framework gets", async ({ page }) => {
  await page.goto("/");
  const frameworks = page.getByRole("radiogroup", { name: "Your framework" });
  await frameworks.getByRole("radio", { name: /Nuxt/ }).click();
  await expect(page.getByText("app/plugins/voice.client.ts")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(frameworks.getByRole("radio", { name: /SvelteKit/ })).toBeChecked();
  await expect(page.getByText("src/hooks.client.ts")).toBeVisible();
});
test("one cat per task, and the awake ones say what went wrong", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cat")).toHaveCount(50);
  await expect(page.locator('.cat[data-awake="true"]')).toHaveCount(4);
  await page.getByRole("button", { name: "Show me one it got wrong" }).click();
  await expect(page.locator(".slip")).toContainText("Show me only the hot contacts");
});
test("reads without scripts, for people and crawlers", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false }), page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Plant it in your frontend" })).toBeAttached();
  await page.goto("/docs");
  await expect(page.getByRole("heading", { name: "where to run it" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const link of await page.locator(".contents a").all()) await expect(page.locator((await link.getAttribute("href"))!)).toHaveCount(1);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(data.mainEntity).toHaveLength(7);
  for (const file of ["/llms.txt", "/llms-full.txt", "/skill.md"]) expect((await (await context.request.get(file)).text()).length).toBeGreaterThan(900);
  await context.close();
});
test("the copy button copies the command", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: /Copy the install command/ }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("npx https://usethevoice.pages.dev/i init");
});
test("grass grows at the end, and the page still ends well without it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".grass canvas")).toHaveCount(0);
  await page.locator(".ends").scrollIntoViewIfNeeded();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "GitHub" })).toBeVisible();
});

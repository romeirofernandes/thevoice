import { expect, test, type Page } from "@playwright/test";

// The page, the agent and the safety checks are real. Only the model's answers are written here.
type Decide = (context: string, steps: string[]) => Record<string, unknown>;
const none = { operation: "none", target: "", value: "", also: [], sources: [], note: "", say: "" };
const find = (context: string, name: RegExp) =>
  context
    .split("\n")
    .find(line => name.test(line))
    ?.match(/\[(\w+)\]/)?.[1] ?? "missing";
async function answer(page: Page, decide: Decide) {
  const sent: string[] = [];
  await page.route("**/api/voice/**", async route => {
    if (route.request().url().endsWith("/session")) return route.fulfill({ json: { ok: true } });
    if (route.request().url().endsWith("/activity")) return route.fulfill({ status: 204 });
    const body = route.request().postDataJSON() as { context: string; steps: string[] };
    sent.push(body.context);
    await route.fulfill({ json: { ...none, ...decide(body.context, body.steps) } });
  });
  return sent;
}
const note = (page: Page) => page.locator('.note[data-open="true"]');
const list = (page: Page) => page.locator(".chores");
test.beforeEach(async ({ page }) => {
  page.on("pageerror", error => {
    throw error;
  });
});

/** A microphone that hears a steady tone. */
const steadyTone = () => {
  navigator.mediaDevices.getUserMedia = async () => {
    const context = new AudioContext(),
      tone = context.createOscillator(),
      out = context.createMediaStreamDestination();
    tone.connect(out);
    tone.start();
    return out.stream;
  };
};

test("answers a question", async ({ page }) => {
  await answer(page, () => ({ kind: "answer", say: "A free package that lets people talk to your app." }));
  await page.goto("/");
  await page.getByRole("button", { name: "What is this, no fluff?" }).click();
  await expect(note(page).getByText("A free package that lets people talk to your app.")).toBeVisible();
});
test("fills the form and adds an item", async ({ page }) => {
  await answer(page, (context, steps) =>
    steps.length === 0
      ? { kind: "act", operation: "fill", target: find(context, /field.*New item/), value: "Tuna" }
      : steps.length === 1
        ? { kind: "act", operation: "click", target: find(context, /Add item/) }
        : { kind: "finished", say: "Added tuna." },
  );
  await page.goto("/");
  await page.getByRole("button", { name: /Add tuna/ }).click();
  await expect(list(page).getByText("Tuna", { exact: true })).toBeVisible();
  await expect(note(page).getByText("Added tuna.")).toBeVisible();
  await expect(page.getByText("Your last request")).toBeVisible();
});
test("removes only after a yes", async ({ page }) => {
  await answer(page, (context, steps) =>
    steps.length === 0
      ? { kind: "act", operation: "click", target: find(context, /Remove Bath/) }
      : { kind: "finished", say: "Removed the bath." },
  );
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
  // The note may move to the other button while the page scrolls.
  await expect(() => field.fill("what does it cost?", { timeout: 700 })).toPass({ timeout: 6000 });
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
  await expect(page.locator(".meadow canvas[data-ready]")).toHaveCount(1);
  const picture = async () => (await page.locator(".hero").screenshot()).toString("base64");
  await page.waitForTimeout(500);
  const before = await picture();
  await page.waitForTimeout(500);
  expect((await picture()) === before).toBe(true);
});
test("shows what each framework gets", async ({ page }) => {
  await page.goto("/");
  const frameworks = page.getByRole("tablist", { name: "Your framework" });
  await frameworks.getByRole("tab", { name: "Nuxt" }).click();
  await expect(page.getByText("app/plugins/voice.client.ts")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(frameworks.getByRole("tab", { name: "SvelteKit" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("src/hooks.client.ts")).toBeVisible();
});
test("one cat per task, and the awake one says what went wrong", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cat")).toHaveCount(50);
  await expect(page.locator('.cat[data-awake="true"]')).toHaveCount(1);
  const card = page.locator(".slip"),
    before = await card.locator(".asked-for").textContent();
  await page.getByRole("button", { name: "Show me the one it got wrong" }).click();
  await expect(card).toContainText("What’s the date I need to order the tiles by?");
  // The old words are gone once the new ones have settled.
  await expect(card.locator(".asked-for")).toHaveCount(1, { timeout: 20_000 }); // GitHub draws this page slowly.
  await expect(card).not.toContainText(before!);
});
test("reads without scripts, for people and crawlers", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false }),
    page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Plant it in your frontend" })).toBeAttached();
  await page.goto("/docs");
  await expect(page.getByRole("heading", { name: "where to run it" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const link of await page.locator(".contents-item").all())
    await expect(page.locator((await link.getAttribute("href"))!)).toHaveCount(1);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(data.mainEntity).toHaveLength(7);
  for (const file of ["/llms.txt", "/llms-full.txt", "/skill.md"])
    expect((await (await context.request.get(file)).text()).length).toBeGreaterThan(900);
  await context.close();
});
test("the copy button copies the command", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page
    .getByRole("button", { name: /Copy the install command/ })
    .first()
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("npx usethevoice init");
});
test("the page ends well before any grass has grown", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".grass canvas")).toHaveCount(0);
  await page.locator(".ends").scrollIntoViewIfNeeded();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "GitHub" })).toBeVisible();
  await page.goto("/docs");
  await page.locator(".ends").scrollIntoViewIfNeeded();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Home" })).toBeVisible();
});
test("there's a meadow before any script runs", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false }),
    page = await context.newPage();
  await page.goto("/");
  expect(await page.locator(".hero").evaluate(node => getComputedStyle(node).backgroundImage)).toContain(
    "data:image/webp",
  );
  expect(await page.locator(".meadow img").evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(
    500,
  );
  await context.close();
});
test("works by voice alone, from waking it to saying yes", async ({ page }) => {
  test.skip(test.info().project.name === "phone"); // No phone browser can do this on the device yet.
  // A browser that can listen on the device, and hears whatever the test says.
  await page.addInitScript(() => {
    class Recogniser extends EventTarget {
      static available = async () => "available";
      processLocally = false;
      heard: unknown[] = [];
      start() {
        Object.assign(window, {
          say: (transcript: string) => {
            this.heard.push({ isFinal: true, 0: { transcript } });
            const event = Object.assign(new Event("result"), {
              resultIndex: this.heard.length - 1,
              results: this.heard,
            });
            this.dispatchEvent(event);
          },
        });
        this.dispatchEvent(new Event("start"));
      }
      abort() {}
    }
    Object.defineProperty(Recogniser.prototype, "processLocally", { value: false, writable: true });
    Object.defineProperty(window, "SpeechRecognition", { value: Recogniser });
  });
  const say = (text: string) =>
    page.evaluate(text => (window as unknown as { say(text: string): void }).say(text), text);
  await answer(page, (context, steps) =>
    steps.length === 0
      ? { kind: "act", operation: "click", target: find(context, /Remove Bath/) }
      : { kind: "finished", say: "Removed the bath." },
  );
  // The browser misheard the last word. Whisper didn't.
  await page.route("**/api/voice/transcribe", route =>
    route.fulfill({ json: { text: "Hey, Voice. Remove the bath. That's it." } }),
  );
  await page.addInitScript(steadyTone);
  await page.goto("/");
  await expect(page.locator(".meadow canvas[data-ready]")).toHaveCount(1);
  await page.keyboard.press("Alt+KeyV");
  const hands = note(page).getByRole("switch", { name: "Hands-free" });
  // Clicking while the note still slides open makes Playwright scroll, and that swaps it for the other note.
  await expect(hands).toBeVisible();
  await page.waitForTimeout(500);
  await hands.click();
  await expect(hands).toHaveAttribute("aria-checked", "true");
  // The button was still recording. That's over, and it says what to say now.
  await expect(note(page).getByText("Say “hey voice”, then what you want, then “that's it”.")).toBeVisible();
  await note(page).getByRole("button", { name: "Close" }).click();
  await expect(note(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => "say" in window)).toBe(true);
  await say("Lovely weather today");
  await expect(note(page)).toHaveCount(0);
  await say("Hey voice");
  await expect(note(page).getByText(/I’m all ears/)).toBeVisible();
  await say("remove the bat");
  await expect(note(page).getByText("remove the bat", { exact: true })).toBeVisible();
  await say("That's it.");
  await expect(note(page).getByRole("button", { name: "Yes, do it" })).toBeVisible();
  await expect(note(page).getByText("Remove the bath.", { exact: true })).toBeVisible();
  await page.waitForTimeout(300); // It opens its ears again after writing.
  await say("okay");
  await expect(list(page).getByText("Bath", { exact: true })).toBeVisible();
  await say("yes");
  await expect(note(page).getByText("Removed the bath.")).toBeVisible();
  await expect(list(page).getByText("Bath", { exact: true })).toHaveCount(0);
  await say("Never mind");
  await expect(note(page)).toHaveCount(0);
});
test("the talk key can be tapped or held", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium" || test.info().project.name === "phone");
  await page.addInitScript(steadyTone);
  let heard = 0;
  await answer(page, () => ({ kind: "answer", say: "Heard you." }));
  await page.route("**/api/voice/transcribe", route => {
    heard++;
    return route.fulfill({ json: { text: "what is this" } });
  });
  await page.goto("/");
  await expect(page.locator(".meadow canvas[data-ready]")).toHaveCount(1);
  const listening = note(page).getByText(/I’m all ears/);
  await page.keyboard.press("Alt+KeyV");
  await expect(listening).toContainText("Press again when you’re done");
  await page.waitForTimeout(700);
  await page.keyboard.press("Alt+KeyV");
  await expect(note(page).getByText("Heard you.")).toBeVisible();
  expect(heard).toBe(1);
  await page.keyboard.down("Alt");
  await page.keyboard.down("KeyV");
  await expect(listening).toContainText("Let go when you’re done");
  await page.waitForTimeout(700);
  await page.keyboard.up("KeyV");
  await page.keyboard.up("Alt");
  await expect(listening).toHaveCount(0);
  await expect.poll(() => heard).toBe(2);
});
test("what you said still goes through when the browser's sound engine is stuck", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium" || test.info().project.name === "phone");
  await page.addInitScript(steadyTone);
  await page.addInitScript(() => {
    AudioContext.prototype.resume = () => new Promise(() => {});
  });
  await answer(page, () => ({ kind: "answer", say: "Heard you." }));
  await page.route("**/api/voice/transcribe", route => route.fulfill({ json: { text: "what is this" } }));
  await page.goto("/");
  await expect(page.locator(".meadow canvas[data-ready]")).toHaveCount(1);
  await page.keyboard.press("Alt+KeyV");
  await expect(note(page).getByText(/I’m all ears/)).toBeVisible();
  await page.waitForTimeout(700);
  await page.keyboard.press("Alt+KeyV");
  await expect(note(page).getByText("Heard you.")).toBeVisible();
});
test("the docs have the talk button too", async ({ page }) => {
  const sent = await answer(page, () => ({ kind: "answer", say: "Node 20 or newer." }));
  await page.goto("/docs");
  const button = page.getByRole("button", { name: "Talk to this page" });
  await expect(button).toBeInViewport();
  await page.evaluate(() => scrollTo({ top: 3000, behavior: "instant" }));
  await expect(button).toBeInViewport();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(() => {});
  });
  await button.click();
  await note(page).getByRole("textbox").fill("which Node do i need?");
  await note(page).getByRole("textbox").press("Enter");
  await expect(note(page).getByText("Node 20 or newer.")).toBeVisible();
  expect(sent[0]).toContain("Node 20");
  await note(page).getByRole("button", { name: "Close" }).click();
  await expect(note(page)).toHaveCount(0);
});
test("sounds can be turned off, and stay off", async ({ page }) => {
  await page.goto("/");
  const mute = page.getByRole("button", { name: "Mute sounds" });
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
});
test("the docs list follows you down the page", async ({ page }) => {
  await page.goto("/docs");
  const list = page.locator(".contents"),
    opener = page.getByRole("button", { name: "On this page" });
  if (await opener.isVisible()) await opener.click();
  await list.getByRole("link", { name: "options" }).click();
  await expect(page.getByRole("heading", { name: "options", exact: true })).toBeInViewport();
  await expect(list.locator('[data-active="true"]')).toHaveText("options");
});
test("the skill command copies wherever it's pressed, even with grass behind it", async ({ page }) => {
  // Without a graphics card, as on GitHub, moving grass draws two frames a second and holds up everything else.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator(".ends").scrollIntoViewIfNeeded();
  await page.locator(".grass[data-grown]").waitFor({ timeout: 10_000 });
  expect(
    await page.locator(".command-plain").evaluate(button => {
      button.scrollIntoView({ block: "center", behavior: "instant" });
      const { left, right, top, bottom } = button.getBoundingClientRect();
      return [left + 3, (left + right) / 2, right - 3].flatMap(x =>
        [top + 3, (top + bottom) / 2, bottom - 3].map(y => button.contains(document.elementFromPoint(x, y))),
      );
    }),
  ).toEqual(Array(9).fill(true));
});
test("the docs copy a code block", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/docs");
  const button = page.getByRole("button", { name: "Copy the code" }).first();
  await button.click();
  await expect(button.locator(".swap")).toHaveAttribute("data-on", "true");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await page.locator(".code code").first().textContent(),
  );
  await expect(button.locator(".swap")).toHaveAttribute("data-on", "false");
});

test("the two buttons under the title are the same size", async ({ page }) => {
  await page.goto("/");
  for (const place of [".hero", "footer"]) {
    const [one, two] = await Promise.all(
      [".command", ".talk-button"].map(name => page.locator(`${place} .actions ${name}`).boundingBox()),
    );
    expect(Math.abs(one!.width - two!.width)).toBeLessThan(1);
    expect(Math.abs(one!.height - two!.height)).toBeLessThan(1);
  }
});

test("scrolls to a section by name, without asking the AI", async ({ page }) => {
  const sent = await answer(page, () => ({ kind: "answer", say: "No." }));
  await page.goto("/");
  await page.locator(".hero .talk-button").click();
  await note(page).getByRole("textbox").fill("scroll to the attacks section");
  await note(page).getByRole("textbox").press("Enter");
  await expect(note(page).getByText(/^Here's 20 attacks/)).toBeVisible();
  await expect(page.locator("#safe-title")).toBeInViewport();
  expect(sent).toHaveLength(0);
});
test("typing works while the browser still asks about the microphone", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: () => new Promise(() => {}) } });
    (window as { MediaRecorder?: unknown }).MediaRecorder ??= class {};
  });
  await answer(page, () => ({ kind: "answer", say: "It costs nothing." }));
  await page.goto("/");
  await page.locator(".hero .talk-button").click();
  await expect(note(page).getByText(/Allow the microphone/)).toBeVisible();
  await note(page).getByRole("textbox").fill("what does it cost?");
  await note(page).getByRole("textbox").press("Enter");
  await expect(note(page).getByText("It costs nothing.")).toBeVisible();
});
test("tells the server what it pressed", async ({ page }) => {
  await answer(page, (context, steps) =>
    steps.length === 0
      ? { kind: "act", operation: "click", target: find(context, /Remove Bath/) }
      : { kind: "finished", say: "Removed the bath." },
  );
  await page.goto("/");
  const record = page.waitForRequest("**/api/voice/activity");
  await page.getByRole("button", { name: "Remove the bath" }).click();
  await note(page).getByRole("button", { name: "Yes, do it" }).click();
  expect((await record).postDataJSON()).toMatchObject({
    goal: "Remove the bath",
    result: "finished",
    asked: [{ agreed: true }],
    steps: [{ status: "worked" }],
  });
});
test("selects the command when it can't be copied", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
  });
  await page
    .getByRole("button", { name: /Copy the install command/ })
    .first()
    .click();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("npx usethevoice init");
});

import { test, expect } from "@playwright/test";
test("landing themes, links, and responsive layout remain usable", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "a voice for",
  );
  const initial = await page.locator("html").getAttribute("data-theme");
  await page.getByRole("button", { name: /Switch to .* theme/ }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    initial === "dark" ? "light" : "dark",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    initial === "dark" ? "light" : "dark",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
});
test("documentation keyboard navigation and code controls work", async ({
  page,
  browserName,
}) => {
  await page.goto("/docs");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "built in your app",
  );
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page
    .getByRole("link", { name: "privacy & persistence", exact: true })
    .click();
  await expect(page.locator("#privacy")).toBeInViewport();
  await expect(page.locator("#privacy")).toContainText("data-voice-private");
});
test("all public pages fit narrow, tablet, and desktop viewports", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/docs"]) {
      await page.goto(path);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          { message: `${path} overflows at ${width}px` },
        )
        .toBe(true);
    }
  }
});
test("keyboard focus reveals below-fold interactive content immediately", async ({
  page,
  browserName,
}) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  let found = false;
  for (let i = 0; i < 22; i++) {
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    found = await page.evaluate(
      () => !!document.activeElement?.closest(".preview-tabs"),
    );
    if (found) break;
  }
  expect(found).toBe(true);
  const target = page.locator(".preview-tabs button:focus");
  await expect(target).toBeInViewport();
  expect(
    await target.evaluate(
      (el) => getComputedStyle(el.closest(".reveal-content")!).opacity,
    ),
  ).toBe("1");
});
test("code highlighting and attribution are usable", async ({
  page,
}) => {
  await page.goto("/docs");
  await expect(page.locator(".docs-code .token").first()).toBeVisible();
  await expect(page.locator("#credits")).toHaveCount(0);
  await expect(page.getByText("credits & limits", { exact: true })).toHaveCount(
    0,
  );
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "romeiro’s", exact: true }),
  ).toHaveAttribute("href", "https://romeiro.dev");
  await expect(
    page.getByRole("link", { name: "romeiro’s", exact: true }),
  ).toHaveCSS("text-decoration-style", "wavy");
});
test("revised landing and voice input keep their intended layout and keyboard controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(page.locator(".contact-section")).toHaveCount(0);
  await expect(
    page.locator(".hero-experience .experience-dissolve"),
  ).toHaveCount(1);
  const browser = await page.locator(".product-preview").boundingBox();
  const copy = await page.locator(".framework-copy").boundingBox();
  expect(browser!.x).toBeGreaterThan(copy!.x + copy!.width);
  expect(browser!.width / browser!.height).toBeLessThan(1.5);
  await expect(page.locator(".footer-wordmark > span")).toHaveText("↗");
  const author = page.getByRole("link", { name: "romeiro’s", exact: true });
  const underline = await author.evaluate(
    (el) => getComputedStyle(el).textDecorationColor,
  );
  expect(underline).toBe("rgb(230, 85, 44)");
  const trigger = page.getByRole("button", {
    name: "will this work with my existing app?",
  });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("region", { name: "will this work with my existing app?" }),
  ).toContainText("built for React");
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("region", { name: "will this work with my existing app?" }),
  ).toHaveCount(0);
});

test("scrolling over code continues down the docs page", async ({ page }) => {
  await page.goto("/docs");
  const block = page.locator("#backend .docs-code pre").first();
  await block.scrollIntoViewIfNeeded();
  const rect = await block.boundingBox();
  await page.mouse.move(rect!.x + rect!.width / 2, rect!.y + rect!.height / 2);
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(before + 100);
});

test("speak now opens an on-page widget and suggestions operate the page", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".hero .button-accent").click();
  const widget = page.getByRole("dialog", {
    name: "Control this page with your voice",
  });
  await expect(widget).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await widget
    .getByRole("button", { name: "Scroll down", exact: true })
    .click();
  await expect(widget.getByRole("status")).toContainText("moved down");
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await widget
    .getByRole("button", { name: "Go to the top", exact: true })
    .click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(2);
  await widget
    .getByRole("button", { name: "Find installation", exact: true })
    .click();
  await expect(widget.locator(".site-voice-results")).toContainText(
    "visible match",
  );
  await page.keyboard.press("Escape");
  await expect(widget).toHaveCount(0);
  await expect(page.locator(".hero .button-accent")).toBeFocused();
});

test("AI copy retains code and the Markdown reference is available", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          (window as Window & { copiedPage?: string }).copiedPage = text;
        },
      },
    }),
  );
  await page.goto("/docs");
  await page
    .getByRole("button", { name: "Copy page for AI", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Copied for your agent" }),
  ).toBeVisible();
  const copied = await page.evaluate(
    () => (window as Window & { copiedPage?: string }).copiedPage,
  );
  expect(copied).toContain("Help me integrate The Voice");
  expect(copied).toContain("```");
  expect(copied).toContain("VoiceAssistant");
  expect(copied).toContain("romeirofernandes-thevoice-0.2.0.tgz thevoice init");
  expect(copied).toContain("keep the signed voice-session handshake via voiceClient");
  expect(copied).toContain("projectContext");
  expect(copied).toContain("mcpServers");
  const response = await page.request.get("/llms-full.txt");
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("integration guide for agents");
  expect(await page.title()).toBe("the voice");
});

test("site widget shows optional interim captions and executes the final recording", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Synthetic microphone uses Chromium; captions are feature-detected.",
  );
  await context.grantPermissions(["microphone"]);
  await page.route("**/api/config", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { provider: "groq", transcription: true },
    });
  });
  await page.route("**/api/voice/transcribe", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ text: "scroll down" }),
    }),
  );
  await page.addInitScript(() => {
    class Captions {
      onresult?: (value: unknown) => void;
      start() {
        setTimeout(
          () => this.onresult?.({ results: [[{ transcript: "scroll down" }]] }),
          50,
        );
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Captions });
  });
  await page.goto("/");
  await page.locator(".hero .button-accent").click();
  const widget = page.getByRole("dialog", {
    name: "Control this page with your voice",
  });
  await widget.getByRole("checkbox", { name: "Live captions" }).check();
  const finish = widget.getByRole("button", { name: "Finish page recording" });
  if (!(await finish.count()))
    await widget.getByRole("button", { name: "Start page recording" }).click();
  await expect(widget.locator(".live-captions")).toContainText("scroll down");
  await finish.click();
  await expect(widget.getByRole("status")).toContainText("moved down");
  await expect(widget.locator(".site-voice-transcript")).toContainText(
    "scroll down",
  );
});

test("theme shortcut, hero launcher visibility and polished widget controls", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".site-header .nav-cta")).toHaveCount(0);
  await expect(page.locator(".voice-launcher")).toHaveCount(0);
  await expect(page.locator(".experience-fallback")).toHaveAttribute(
    "src",
    "/art/hero-readable-light.jpg",
  );
  const theme = await page.locator("html").getAttribute("data-theme");
  await page.keyboard.press("d");
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    theme === "dark" ? "light" : "dark",
  );
  await page.locator(".hero .button-accent").click();
  const widget = page.getByRole("dialog");
  await widget.getByRole("textbox").focus();
  await expect(widget.getByRole("textbox")).toHaveCSS("outline-style", "none");
  await expect(
    widget.locator(".site-voice-suggestions button").first(),
  ).toHaveCSS("border-radius", "999px");
});

test("animated clicks respect cancellation before activating a real control", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(
    async (path) => {
      const { browserHost } = await import(path);
      const target = document.createElement("button");
      target.dataset.voiceId = "motion-target";
      target.textContent = "Motion test";
      target.style.cssText = "position:fixed;top:150px;left:150px";
      document.body.append(target);
      let clicks = 0;
      target.onclick = () => clicks++;
      const host = browserHost();
      const abort = new AbortController();
      const step = {
        id: "click",
        operation: "click",
        target: "motion-target",
        args: {},
        dependsOn: [],
      };
      try {
        const pending = host.execute(step, abort.signal).catch(() => {});
        await new Promise((resolve) => requestAnimationFrame(resolve));
        abort.abort();
        await pending;
        const canceled = clicks === 0;
        await host.execute(step, new AbortController().signal);
        return { canceled, clicks };
      } finally {
        target.remove();
      }
    },
    "/@fs/" + process.cwd() + "/packages/react/src/host.ts",
  );
  expect(result).toEqual({ canceled: true, clicks: 1 });
});

test("startup recovers from a failed application module without exposing the plain fallback", async ({
  page,
}) => {
  let attempts = 0;
  await page.route("**/src/main.tsx", (route) =>
    ++attempts === 1 ? route.abort() : route.continue(),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "a voice for",
    { timeout: 15000 },
  );
  expect(attempts).toBeGreaterThan(1);
  await expect(page.locator(".static-page")).toHaveCount(0);
});

test("hero and speech section share one scene that responds to the first scroll", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".experience-visual")).toHaveCount(1);
  await expect(page.locator(".hero-experience .intent-transition")).toHaveCount(
    1,
  );
  await page.evaluate(() => window.scrollTo({ top: 60, behavior: "instant" }));
  await expect
    .poll(() =>
      page
        .locator(".experience-hero")
        .evaluate((el) => Number(getComputedStyle(el).opacity)),
    )
    .toBeLessThan(0.95);
  await page.evaluate(() =>
    window.scrollTo({ top: innerHeight * 0.5, behavior: "instant" }),
  );
  await expect
    .poll(async () =>
      Math.abs((await page.locator(".experience-visual").boundingBox())!.y),
    )
    .toBeLessThan(2);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".experience-visual")).toHaveCount(0);
  await expect(page.locator(".experience-static-image")).toHaveCount(2);
});

test("landing header fades its surface and the framework preview does not clip", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const header = page.locator(".site-header");
  await expect(header).toHaveClass(/is-landing/);
  await expect
    .poll(() =>
      header.evaluate((el) => getComputedStyle(el, "::before").opacity),
    )
    .toBe("0");
  await page.evaluate(() => window.scrollTo({ top: 120, behavior: "instant" }));
  await expect
    .poll(() =>
      header.evaluate((el) => getComputedStyle(el, "::before").opacity),
    )
    .toBe("1");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect
    .poll(() =>
      header.evaluate((el) => getComputedStyle(el, "::before").opacity),
    )
    .toBe("0");
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    const result = await page.locator(".product-preview").evaluate((frame) => {
      const box = frame.getBoundingClientRect();
      return [
        ...frame.querySelectorAll(
          ".preview-content,.preview-voice,.preview-tabs",
        ),
      ].every((el) => el.getBoundingClientRect().bottom <= box.bottom + 1);
    });
    expect(result, `Preview content clipped at ${width}px`).toBe(true);
  }
});

test("the sticky portrait stays inside its section after scrolling past it", async ({ page }) => {
  await page.setViewportSize({ width: 2000, height: 1150 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.locator(".ownership").waitFor();
  await page.evaluate(() => {
    const section = document.querySelector(".ownership")!;
    window.scrollTo({ top: section.getBoundingClientRect().top + scrollY - innerHeight * 0.65, behavior: "instant" });
  });
  await expect.poll(() => page.evaluate(() => {
    const section = document.querySelector(".ownership")!.getBoundingClientRect();
    return document.elementsFromPoint(innerWidth / 2, section.top + 20)
      .some(el => el.closest(".experience-visual"));
  })).toBe(false);
});

test("caption controls stay compact and stable when toggled in a small popup", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { SpeechRecognition: class { start() {} abort() {} } });
  });
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/");
  await page.locator(".hero .button-accent").click();
  const panel = page.getByRole("dialog");
  const captions = panel.getByRole("checkbox", { name: "Live captions" });
  await expect(captions).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    const before = await panel.evaluate(el => (el as HTMLElement).offsetHeight);
    for (let i = 0; i < 4; i++) {
      await captions.click();
      await expect(captions).toHaveAttribute("aria-checked", i % 2 === 0 ? "true" : "false");
      const after = await panel.evaluate(el => (el as HTMLElement).offsetHeight);
      expect(after).toBe(before);
      const fits = await panel.evaluate(el => {
        const content = el.querySelector(".site-voice-content")!;
        const checkbox = el.querySelector('[role="checkbox"]')!.getBoundingClientRect();
        return content.scrollWidth <= content.clientWidth && Math.abs(checkbox.width - 22) < 1 && Math.abs(checkbox.height - 22) < 1;
      });
      expect(fits).toBe(true);
    }
  }
});

test("navbar has no bottom edge, link focus uses an underline, and the playground is removed", async ({ page }) => {
  await page.goto("/playground");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('a[href*="playground"]')).toHaveCount(0);
  const github = page.getByRole("navigation").getByRole("link", { name: "github", exact: true });
  await expect(github).toHaveText("github");
  await page.keyboard.press("Tab");
  await github.focus();
  await expect(github).toHaveCSS("outline-style", "none");
  await expect(github).toHaveCSS("text-decoration-line", "underline");
  expect(await page.locator(".site-header").evaluate(el => getComputedStyle(el, "::before").borderBottomWidth)).toBe("0px");
  await page.locator(".portrait-cta").click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("docs highlights glide, copy feedback swaps, and code blocks show all lines", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (text: string) => Object.assign(window, { copiedCode: text }) },
  }));
  await page.goto("/docs");
  const nav = page.getByRole("navigation", { name: "Documentation sections" });
  await nav.getByRole("link", { name: "registered actions", exact: true }).hover();
  await expect(nav.locator(".docs-nav-highlight")).toHaveCount(1);
  await nav.getByRole("link", { name: "registered actions", exact: true }).click();
  await expect(page.locator("#actions")).toBeInViewport();
  for (const block of await page.locator(".docs-code pre").all()) {
    expect(await block.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  }
  const copy = page.locator("#actions .copy-code");
  await copy.click();
  await expect(copy).toHaveAccessibleName("Copied command");
  await expect(copy.locator(".copy-feedback")).toContainText("Copied");
  expect(await page.evaluate(() => (window as Window & { copiedCode?: string }).copiedCode)).toContain("create-project");
  await page.setViewportSize({ width: 1440, height: 1000 });
  const tools = page.locator(".agent-page-tools");
  const button = tools.getByRole("button", { name: "Copy page for AI" });
  const toolsBox = await tools.boundingBox();
  const buttonBox = await button.boundingBox();
  expect(Math.abs(buttonBox!.x + buttonBox!.width - toolsBox!.x - toolsBox!.width)).toBeLessThan(2);
});

test("docs sidebar returns to the visible section after hover and keeps its marker in sync", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/docs");
  const nav = page.getByRole("navigation", { name: "Documentation sections" });
  await page.locator(".docs-intro h1").waitFor();
  const heading = await page.locator(".docs-intro h1").boundingBox();
  const start = await nav.getByRole("link", { name: "start here", exact: true }).boundingBox();
  expect(Math.abs(heading!.y - start!.y)).toBeLessThan(2);
  expect(await page.locator(".site-header").evaluate(el => getComputedStyle(el, "::before").boxShadow)).toBe("none");
  await nav.getByRole("link", { name: "AI agents & MCP", exact: true }).click();
  await page.locator("#backend").evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 130, behavior: "instant" }));
  await page.mouse.move(1000, 200);
  const backend = nav.getByRole("link", { name: "backend & testing", exact: true });
  await expect(backend).toHaveAttribute("aria-current", "location");
  await expect(backend.locator(".docs-nav-highlight")).toHaveCount(1);
  await nav.getByRole("link", { name: "voice modes", exact: true }).hover();
  await page.mouse.move(1000, 200);
  await expect(backend.locator(".docs-nav-highlight")).toHaveCount(1);
  await page.locator("#actions").evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 130, behavior: "instant" }));
  await expect(nav.getByRole("link", { name: "registered actions", exact: true })).toHaveAttribute("aria-current", "location");
});

GATE: FAIL 37 on the custom landing checker. No design-gate pass is claimed.

# verification

## automated checks

- TypeScript checking passes.
- 27 unit/integration tests pass across workflow execution, server boundaries, local-only provider routing, DOM privacy, CLI setup and installed-bin invocation, audio cancellation, and wake-detector lifecycle.
- 25 Playwright checks pass across Chromium, Firefox, and WebKit. Two microphone tests are intentionally skipped outside Chromium because that fixture uses Chromium's fake audio device.
- the browser suite covers actual host-state changes, approval, clarification, cancellation, keyboard focus, theme persistence, and overflow at 320, 768, 1024, and 1440 pixels.
- all four distributable packages build with typed exports. Packed tarballs install and import in a separate consumer project. Licenses and readmes are included.
- the CLI previews client, server, and configuration scaffolding without writing until --apply. Existing setup is not overwritten.
- the Workers example bundles with wrangler deploy --dry-run. No account deployment was performed.
- the production Node reference serves /, /docs, /playground, and /api/config with successful responses.
- npm audit --omit=dev reports zero vulnerabilities.

## landing review

the design uses warm paper and charcoal themes, orange accents, Bricolage Grotesque, Instrument Serif, and DM Mono. Generated Renaissance/dither artwork, a code-rendered ASCII alternative, the requested VengeanceUI dissolve, beUI magnetic controls, and a Unified-inspired theme wipe are implemented. Fonts are self-hosted WOFF2 files. Artwork runtime copies are JPEG-compressed, with original PNGs retained.

the custom design gate expects its own HTML templates, class names, fixed screen sections, motion markers, and copy patterns. This React implementation does not follow that entire template. Its reports include genuine issues and false positives. Contrast, keyboard reveal behavior, focus-ring clipping, and heading sizing were addressed during review. Dedicated browser tests verify immediate keyboard visibility. The last gate report predates some final accessibility fixes and remains a failed report, not evidence of a pass. No waivers were applied.

notable mismatches include treating Three.js #include <common> as a reserved identifier declaration, treating the theme switch as a menu toggle, missing the rendered app preview as a visual, and rejecting the sticky dissolve explicitly requested in the brief. Other section rhythm and copy-style findings remain design-policy differences. The shader also has a static-image fallback.

### recorded gate findings

- **shader-lint** — assets/scroll-dissolve-reveal-BBV52HeZ.js "common" — a shader uses "common" as a name (line 7: #include <common>): GLSL ES reserves it, so a strict GPU rejects the whole shader and the picture stays empty
- **pinned** — section.contact-section > div.contact-visual > div.relative.w-full > div.sticky.top-0 — held on screen for 1 screen of scroll (position: sticky) while the page moves on
- **no-visual** — section#how-it-works "your app. their words." — no picture, effect or mock in this section; a feature section needs a visual
- **no-visual** — main#main > section.ownership.section-pad "your codebase. your call." — no picture, effect or mock in this section; a feature section needs a visual
- **no-visual** — section#installation "a few lines. a whole new way in." — no picture, effect or mock in this section; a feature section needs a visual
- **text-only** — main#main > section.faq.section-pad "before you say hello." — the closing section is only text: no picture, icon, mock or effect in it
- **cta** — main#main > section.faq.section-pad "before you say hello." — the last section before the footer ends with no button
- **copy-headings** — section#how-it-works > div.reveal-content.section-heading-row > h2 "your app. their words." — "your app. their words." names no product, part, place or section (8 headings like it; at most one brand line per page) (and 7 more like it: "the distance between int", "your codebase. your call", "your infrastructure.", "an app that understands.", ...)
- **section-gaps** — main#main > section.ownership.section-pad / section#installation — 164px between these sections, +64% against the median 100px
- **section-gaps** — section#installation / main#main > section.faq.section-pad — 164px between these sections, +64% against the median 100px
- **section-tile** — section#how-it-works "your app. their words." — the section is 1042px tall (1.16 screens at 1440x900), not one screen or two: the screen one screen on from its top (scroll 1800px) shows 142px of it and 758px of the next section, its heading "the distance between intent an" on screen
- **focus-visible** — div.reveal-content:nth-of-type(3) > div.product-preview.app-frame > div.preview-tabs:nth-of-type(3) > button:nth-of-type(1) "01 navigate an app" — Tab stop 11, button "01 navigate an app": the focus lands on something you cannot see
- **focus-visible** — div.reveal-content:nth-of-type(3) > div.product-preview.app-frame > div.preview-tabs:nth-of-type(3) > button:nth-of-type(2) "02 fill a form" — Tab stop 12, button "02 fill a form": the focus lands on something you cannot see
- **focus-visible** — section#installation > div.reveal-content.install-layout:nth-of-type(2) > div:nth-of-type(1) > a.button.button-ink "read the integration guide" — Tab stop 16, a "read the integration guide": the focus lands on something you cannot see
- **focus-visible** — div.reveal-content.install-layout:nth-of-type(2) > div.code-window:nth-of-type(2) > div.code-tabs:nth-of-type(1) > button:nth-of-type(1) "React" — Tab stop 17, button "React": the focus lands on something you cannot see
- **hero-enter** — main#main > section.hero — the hero does not enter on load: no head line setting html.m-enter (motion.md, The hero's entrance)
- **moment-none** — (the page) — a software page (--type) deals no moment: every kind carries one, two on a long page (moments.md)
- **gl-fallback** — div.relative.w-full > div.sticky.top-0 > div > div "the distance between intent and action." — with its shader rejected (as a strict GPU rejects a reserved word) the WebGL picture shows only its ground (100% one colour, #020202): it needs a still fallback picture
- **hero-screen** — main#main > section.hero > div.hero-footer.mono > span "built for humans. controlled by you." — "built for humans. controlled by " ends at 877px, below the hero's content line at 876px (the 900px screen less 24px) (SR-1)
- **hero-screen** — main#main > section.hero > div.hero-footer.mono > a "scroll to make contact" — "scroll to make contact" ends at 877px, below the hero's content line at 876px (the 900px screen less 24px) (SR-1)
- **section-height** — main#main > footer.footer.section-pad "a little less friction. a little more fr" — the section is 574px tall (0.6 screens), 326px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
- **section-height** — section#installation "04 / make it yoursTypeScript, all the wa" — the section is 675px tall (0.7 screens), 225px short of one screen (900px): every section after the hero is one screen or two, 2px either way (and 2 more like it: "01 / the frameworkless c", "03 / built to belong to ") (SR-2)
- **section-air** — section#how-it-works > div.reveal-content:nth-of-type(3) > div.product-preview.app-frame > div.preview-tabs "01 navigate an app02 fill a form03 run a" — a top border across 100% of the container, between the section's content: sections and their parts are told apart by air and ground, not lines (SR-3)
- **one-section** — main#main > footer.footer.section-pad > a.footer-wordmark "say hello.↗" — the screen at scroll 5400px (stride 6) shows 425px of section 7 and the heading of section 7 whole and the content of 2 sections, over 24px each beside section 6: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
- **one-heading** — main#main > section.ownership.section-pad > div.reveal-content.section-heading-row > h2 "your codebase.your call." — headings of two sections show whole on one screen at 11 of 111 scroll positions (9.9%; at scroll 3200, 3250, 3300, 3350px), here with "+": at most 3% on a desktop (SR-5)
- **container-edges** — div#root "Skip to contentthe voice.the frameworkdo" — a <div> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (SR-6)
- **container-edges** — main#main > section.hero "open source. human first.a framework for" — the section needs exactly one in-flow child .wrap (it has 4 in-flow children, 0 .wrap) (SR-6)
- **container-edges** — main#main > section.hero > div.hero-art — a child of section 1 beside its .wrap is no valid background layer: not img, picture, video or canvas; does not span the screen from 0 to 1440px; z-index -2, not 0 (and 10 more like it: "human → computer", "open source. human first", "01 / the frameworkless c") (SR-6)
- **container-edges** — div.reveal-content:nth-of-type(3) > div.product-preview.app-frame > div.preview-top > span.mono "your-app.local" — 1 text block starts on a left line at x 686, 614px from the container's left: text starts on the container's left, or on one split line (x 622, 732, 842) (SR-6)
- **container-edges** — main#main > section.hero > div.hero-fingertip > span.fingertip-label.mono "human → computer" — 1 text block starts on a left line at x 667, 595px from the container's left: text starts on the container's left, or on one split line (x 622, 732, 842) (SR-6)
- **container-edges** — div.preview-body > div.preview-content > h3 > span.preview-count "03" — 1 text block starts on a left line at x 445, 373px from the container's left: text starts on the container's left, or on one split line (x 622, 732, 842) (and 2 more like it: x 305, x 280) (SR-6)
- **split-pair** — section#installation > div.reveal-content.install-layout "a few lines.a whole new way in.Keep your" — the split's columns are off the page's one pair of lines: its right column starts at x 755, on none of the split lines 622 (k=5), 732 (k=6), 842 (k=7) (SR-8)
- **split-pair** — main#main > section.faq.section-pad > div.faq-layout "before yousay hello.will this work with " — the split's columns are off the page's one pair of lines: its right column starts at x 755, on none of the split lines 622 (k=5), 732 (k=6), 842 (k=7) (SR-8)
- **heading-scale** — section#how-it-works > div.reveal-content.section-heading-row > h2 "your app. their words." — an h2 at 57.2px, as large as the h1 (49.7px) or larger (and 2 more like it: "your codebase. your call", "a few lines. a whole new")
- **menu-toggle** — div#root > header.site-header > div.header-actions > button.theme-toggle.icon-button:nth-of-type(1) "Switch to light theme" — the menu button ("Switch to light theme") has no aria-expanded: a screen reader cannot tell the menu is open or shut
- **container** — page — no .wrap
- **copy-two-fragment** — copy x3: "your app. their words.", "your codebase. your c...", "a few lines. ... — two-fragment headings "X. Y.": 3, budget 1 (a tic, not a device)

## not verified in this environment

- live Groq transcription and Qwen responses are now verified with developer-supplied credentials. The browser microphone path using a known spoken WAV fixture also completed a real host filter action. Credentials are kept only in ignored local configuration.
- live Whisper/Ollama inference and local hardware performance: model services were not provisioned. whisper.cpp needs FFmpeg and --convert for browser recording formats.
- real-microphone accuracy, long hands-free sessions, and local wake-model performance across physical devices. Mocked tests establish lifecycle and routing behavior, not recognition quality.
- real Chrome, Edge, Firefox, and Safari audio permissions/codecs and screen-reader checks with VoiceOver/NVDA. WebKit automation is not certification of real Safari audio.
- usability sessions with people who rely on speech input.
- authenticated production hosting and npm registry publication. Source packaging and deployment dry runs are complete.

the actionable checklist is in manual-checks.md. These limitations are also described in the integration documentation.


## interface revision

- simplified the playground into a request panel and a live workspace, with a larger microphone control, textarea, examples, and optional voice settings.
- integrated the requested React Bits Glide Select in activation and task-filter controls, with its license retained.
- removed the public credits section, added code syntax highlighting, and increased small body/code/label sizes.
- loosened hero letter spacing, removed repeated diagonal arrows, and added the linked crafted-by attribution with a wavy underline.
- added Lenis scrolling and ordered section-part entrances, with reduced-motion and keyboard alternatives.
- replaced the portrait with a clean abstract signal illustration and generated three sharp transparent feature illustrations. Native alpha channels were verified.
- browser tests run on a separate sandbox port so automated fixtures never consume the developer's live Groq keys.

### live workflow follow-up

The microphone E2E check used a known spoken WAV fixture as Chromium's audio input; it was not a physical microphone accuracy test. The requested models were used without switching providers or models. A live profile check initially asked for clarification because the example supplied a statement rather than a command; the example was updated to request opening and filling onboarding explicitly.

After making the examples explicit (including a task title), live profile filling and the approved three-step workflow both passed against the configured Groq/Qwen models. The completed workflow created Launch, added Sarah to the local workspace, and added the specified task. Required missing values still produce clarifications rather than invented inputs.

### page controls and backend guide

- added scroll and visible-text search to the validated plan contract and browser host. private and excluded content remains outside search.
- verified navigation to a registered route without a rendered link, and page controls under the registered-action policy.
- `npm run check`: typechecking, 30 unit tests, and all workspace builds passed.
- `npm run test:browser`: 28 passed across Chromium, Firefox, and WebKit, with 2 intentional microphone-fixture skips.
- a live request to the configured Groq backend returned the expected dependent find-then-scroll plan. browser execution is covered by the cross-browser fixture tests. a separate live browser smoke attempt stalled and was stopped, so it does not establish live end-to-end execution of these new commands.
- documented the runnable Hono backend, development ports, request flow, and local testing steps. pushing source is separate from deploying it.

### landing layout and Unified input revision

- removed the standalone signal illustration and ASCII section. the VengeanceUI shader now dissolves the existing hand artwork into the page at the hero/framework boundary, with a static reduced-motion fallback.
- moved the framework copy beside a browser preview with a 1.3 aspect ratio, stacking it on smaller screens.
- restored the diagonal footer arrow and colored romeiro’s wavy underline orange.
- animated FAQ height and opacity with keyboard-operable buttons, expanded states, named regions, and reduced-motion support.
- aligned the playground to the navbar gutters. ported Unified’s textarea, inset microphone/stop button, and audio/ui waveform layout from VoiceFormBuilder and SpeakingWaveform, feeding the existing audio meter instead of opening a second microphone stream.
- `npm run check` passed with 30 unit tests. all-browser checks passed with 31 tests and 2 intentional microphone-fixture skips. the final footer/layout checks also passed in all three browsers.
- inspected desktop light/dark, the hero dissolve, open FAQ, recording waveform, footer, and mobile browser preview screenshots. these use a synthetic microphone, not a physical-device recognition test.
- the optional design skill gate reports `GATE: OPEN 32 (rounds used up)`. its full open findings are recorded in ui-revision-gate.txt. these include existing template markup, section-height, heading/copy rules, and a theme-button-as-menu false positive. the gate is not a passing design certification.

### on-page voice, agent support, and SEO

- removed the code-block-wide Lenis prevention and enabled nested scrolling. synchronized Lenis with current document dimensions and native scroll position before wheel input, preventing jumps after dynamic content or programmatic navigation.
- Speak now opens a bottom-right widget on the current page. suggestions exercise scrolling, text search, and navigation through the real validated host pipeline. the workspace example remains available separately.
- the widget includes the Unified-style inset microphone and audio/ui waveform, final transcript, execution results, and optional browser interim captions. browser caption previews are explicitly opt-in because they may use a separate online recognition service.
- page requests wait for backend configuration/session readiness. close and Escape stop capture, cancel the active request, and restore focus to the opener, including WebKit's pointer-focus behavior.
- added Copy page for AI, Markdown references, and a local MCP package. verified tools, resources, and prompts through an in-memory MCP client, then performed a real stdio handshake/tool call against the built distribution. npm pack dry-run includes the bundled guide and executable.
- `npm run check` passed: typechecking, 32 unit tests, and all workspace builds. final browser suite: 41 passed, 4 intentionally skipped because synthetic microphone tests target Chromium. optional caption recognition uses a fixture; physical microphone/browser-service accuracy is not established by this test.
- added crawler-readable static content, route metadata, canonical URLs, robots/sitemap, correct 404s, and a 1200 × 630 sharing image. production HTTP checks passed. Lighthouse technical SEO: 100/100 for home and docs; details in seo-audit.json and ../seo.md.
- rewrote the README in romeiro's voice with the project's origin, practical setup/integration instructions, architecture, MCP setup, and images.

### warm artwork and guided action motion

- generated separate warm-paper hero artwork and a hand-to-signal transition image. removed CSS inversion from the light hero, moved the two-texture dissolve into its own chapter before the framework section, and retained a static reduced-motion illustration.
- removed the framework eyebrow, navbar Speak now button, and floating launcher while the hero remains visible. added the D theme shortcut, ignoring editable controls and modifier combinations.
- replaced captions with beUI animated collapsible/checkbox components, used Glide Select for the profile role, changed suggestions to pills, and removed the nested textarea focus outline.
- added cancellable eased scrolling and an on-page animated click indicator. this is a rendered pointer, not control of the operating-system cursor. targets are rechecked before activation and cancellation prevents a click.
- guarded startup retries a failed application import once and displays a reload control on persistent failure rather than exposing the crawler fallback. a deliberately aborted module request recovered in all three browser engines.
- typechecking, 32 unit tests and production builds passed. the full browser suite passed 44 cases with four synthetic-microphone skips; six additional focused browser cases passed for cancel-safe click motion and failed-module recovery. inspected the light hero and normal/reduced-motion transition screenshots.

### continuous hero-to-portrait scene

- replaced the independently composed light hero with a palette edit referenced from the original dark hero. generated a cleaner speaking-portrait background and a composition-matched light version.
- consolidated hero and following section into one sticky background scene. progress is measured from page scroll y=0, so the hero dissolves into the portrait without duplicating or resetting its image below the fold. removed the bright sparkle rim in this color-preserving path, and faded hero copy out during the transition.
- the portrait section now relates the imagery to speech accessibility: a microphone opening a door when a mouse cannot. the launcher visibility follows only the hero foreground, not the entire shared scene.
- typechecking, 32 unit tests, and workspace builds passed. the full browser suite passed 50 tests with four microphone-fixture skips. focused checks cover early scroll response, one shared scene, sticky positioning, and switching to still images when reduced motion changes at runtime.
- visually inspected initial, early, intermediate, and completed scroll states, plus the light hero. WebGL failure uses the selected theme's front image as its fallback.

### overlay navbar and shorter scene

- the landing navbar now overlays the hero artwork at the top. a separate backdrop/border surface fades in on scroll and out on returning to y=0; other pages retain their existing header layout.
- restored the bright dissolve rim after scrolling begins. at y=0 the fragment shader returns the original texture directly, excluding all sparkle, edge glow and dissolve masking.
- shortened the portrait chapter from a full viewport to roughly 62svh, with a mobile content-height minimum.
- fixed framework clipping by preventing the browser body's contents from shrinking and removing the preferred frame aspect ratio at narrower widths, letting the frame grow around its content.
- typechecking, 32 unit tests and builds passed. browser checks passed for the existing 53 cases plus all three final header/layout regression cases after fixing the tablet breakpoint. four synthetic microphone cases remain intentionally skipped. regression checks measure actual preview content bounds at 1440, 1024 and 390px, and backdrop opacity at top/scroll/return-to-top.

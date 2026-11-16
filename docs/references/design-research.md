# Design and voice implementation references

Retrieved 2026-11-16 from primary sources. These downloaded files are reference material, not a request to install an entire library.

## Emil Kowalski

The canonical [design-engineering skill](https://github.com/emilkowalski/skills/blob/main/skills/emil-design-eng/SKILL.md), [UI cheatsheet](https://github.com/emilkowalski/skills/blob/main/ui-cheatsheet.md), and [performance cheatsheet](https://github.com/emilkowalski/skills/blob/main/performance-cheatsheet.md) are saved in `emil/`. Use subtle press feedback, explicit transition properties, reduced motion, hover-capability gating, and spring interpolation for decorative pointer movement. Keep frequent editor actions immediate. Use any reveal for the first view only; transcript updates must stay readable and fast. The skill contains a required Before/After table format for UI reviews.

## beUI source and license

Official [registry index](https://beui.dev/registry.json) supplies installable names. The initial guessed `magnetic-button` name is invalid; the real item is `button-magnetic`.

- [Magnetic button registry](https://beui.dev/r/button-magnetic.json), saved as `beui/button-magnetic.registry.json`, contains actual source for six files. The wrapper uses Motion motion values and springs, resets on pointer leave, and disables decoration for reduced motion and non-hover pointers. The button wrapper defaults to strength 0.25; consider 0.10–0.16 for this quiet product. Use for a single prominent start/record control.
- [Text reveal registry](https://beui.dev/r/text-reveal.json), saved as `beui/text-reveal.registry.json`, contains actual source for three files. Suitable for a one-time introduction, not live transcription. Avoid importing whole example pages.
- [Upstream MIT license](https://github.com/starc007/ui-components/blob/main/LICENSE), retained as `beui/LICENSE`: copyright 2026 Saurabh Chauhan. Preserve its notice with substantial adapted source. Dependencies declared by registry: `motion`, `clsx`, `tailwind-merge`.

No ASCII-text registry entry exists in the current index. Use the downloaded magnetic component as the concrete beUI contribution; a custom code-native ASCII surface can remain original.

## Unified theme transition

Actual upstream sources retained as `unified-theme-transition.js`, `unified-theme-toggle.jsx`, and `unified-theme-transition.css`:

- [Transition helper](https://github.com/romeirofernandes/unified/blob/main/frontend/src/lib/theme-transition.js): feature-detect `document.startViewTransition`, bypass for reduced motion, guard concurrent transitions, synchronously commit React theme changes with `flushSync`, catch skipped transition readiness, unlock on finished success/failure.
- [Theme control](https://github.com/romeirofernandes/unified/blob/main/frontend/src/components/landing/ThemeToggle.jsx): toggles resolved light/dark theme; accessible name states the destination.
- [Transition CSS](https://github.com/romeirofernandes/unified/blob/main/frontend/src/index.css#L601): old root has no animation and z-index -1. Incoming dark theme wipes bottom to top; incoming light wipes top to bottom. Both last 850ms with `cubic-bezier(0.45, 0, 0.55, 1)` and `clip-path: polygon(...)`; blur moves 8px → 4px → 0. Reproduce this specific occasional transition because the user requested it. The helper skips view transitions entirely for reduced motion, despite an additional 150ms fade CSS fallback.

## Browser wake phrase without Picovoice

**Recommended architecture:** own the microphone stream, capture PCM via AudioWorklet, and send audio to the selected cloud or local transcription path. Match a configurable wake phrase in normalized transcription while waiting; after detection retain trailing words and enter dictation. Keep a short overlap/ring buffer and deduplicate text to prevent clipping the first dictated words. A stop phrase must be removed before inserting text. This recommendation is an implementation inference, not a claimed turnkey wake-word package. It means waiting audio is transcribed; clearly distinguish local processing from audio sent to a chosen provider.

The [openWakeWord official FAQ](https://github.com/dscripka/openWakeWord#faq) says a browser JavaScript implementation requires additional porting; upstream instead offers browser audio streaming to a Python WebSocket backend. Its input is 16-bit 16kHz PCM, generally multiples of 80ms. A full browser port must implement mel spectrogram, shared embeddings, stateful windows, and classifier, not just load a single ONNX file. Code is Apache 2.0 but bundled pretrained wake models are [CC BY-NC-SA 4.0](https://github.com/dscripka/openWakeWord#license). Do not silently bundle those as a commercially reusable implementation.

[ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) makes custom browser inference feasible, but does not itself supply the missing wake-word pipeline. A separate local Python openWakeWord service is a valid later integration if trained/licensed models and service management are explicitly provided.

For browser-local STT, [Transformers.js automatic speech recognition](https://huggingface.co/docs/transformers.js/en/pipelines#automatic-speech-recognition) supplies a Whisper pipeline; weights download and cache on first use. Use a worker, show download progress, and keep a WebAssembly path rather than requiring WebGPU. Transcribing frequent chunks for wake detection has CPU/battery/latency costs; an audio level gate is only silence detection and must not be described as wake-word recognition.

[Microphone capture](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) and [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet) are broadly available in Chrome, Edge, Firefox, and Safari under secure context/permission constraints. Runtime-check capture, recorder codecs, and audio context state; resume audio from a user gesture. This shared path supports all four desktop browsers independently of browser dictation services, subject to real-browser testing.

Native [SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) can be an optional convenience. It may use a remote browser-managed service; it does not let this application select its own cloud STT backend and cannot promise offline operation. Feature detect `SpeechRecognition || webkitSpeechRecognition`, handle `error`/`end`, and keep the capture-to-provider path available. Current [MDN compatibility source](https://github.com/mdn/browser-compat-data/blob/main/api/SpeechRecognition.json) lists newer Firefox support at version 160; older Firefox is still relevant. Do not hard-code “Firefox never supports dictation” or infer reliable always-on behavior from API presence. Test actual installed browser versions; capability presence is distinct from service availability.

## portfolio glass reference

Navbar surface checked against `romeirofernandes/me` at commit `85efaf23ee464e6c70e53338c7bc3d28ca716ba3`:

- https://github.com/romeirofernandes/me/blob/85efaf23ee464e6c70e53338c7bc3d28ca716ba3/frontend/src/components/Sidebar.jsx
- https://github.com/romeirofernandes/me/blob/85efaf23ee464e6c70e53338c7bc3d28ca716ba3/frontend/src/components/ProfileCard.jsx
- https://github.com/romeirofernandes/me/blob/85efaf23ee464e6c70e53338c7bc3d28ca716ba3/frontend/src/index.css

The reference uses translucent fills, `backdrop-blur-xl`, a faint white border and `shadow-xl`. The Voice adapts that surface to a full-width strip with a bottom edge, retaining the reference's 15% black fill in dark mode and using a translucent warm light fill in light mode for readable dark text. No floating margins, rounded outer corners or directional gradient. Hero-top transparency is retained.

## docs navigation and copy motion

Added the actual Be UI registry components from https://beui.dev/r/shared-layout-bg.json and https://beui.dev/r/action-swap-blur.json. Registry snapshots are saved beside the existing Be UI license in `docs/references/beui/`. The shared-layout background accepts an `activeKey` fallback so the current docs section stays highlighted after hover/focus leaves. Blur-swap text and icons are used in code-copy controls; the page-copy action uses `ActionSwapBlurButton` with clipboard-controlled state rather than cycling on click. Existing motion tokens, Hugeicons and theme colors are retained.

Code blocks now grow to their full content height. The page-copy action aligns to the right of the article toolbar. Section links use a single scroll owner, wait for cross-page targets to mount, and honor reduced motion. Verified desktop light and mobile dark layouts, copying actual code, and smooth framework navigation from both home and docs across Chromium, Firefox and WebKit.

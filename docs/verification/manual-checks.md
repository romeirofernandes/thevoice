# environment-dependent verification

Automated fixtures do not establish microphone quality, actual Safari behavior, model accuracy, or accessibility for a person with a motor disability. Record browser version, device, provider/model, and observations when running these checks.

## microphone and audio

- [ ] On real Chrome, Edge, Firefox, and Safari, grant permission from an explicit activation and capture an English request.
- [ ] Deny permission, disconnect the microphone, and submit silence. Check that typed input remains usable.
- [ ] Verify browser codec selection against the configured transcription service, especially Safari MP4 recordings.
- [ ] Stop a recording and confirm media tracks and audio contexts close.
- [ ] Complete three hands-free turns, clarify a target, approve a plan, and say cancel while work is active.
- [ ] Verify the assistant's spoken response does not trigger another request. Toggle sound and stop the session during speech.
- [ ] Load the local wake recognizer, wait for model setup, say the configured phrase, then speak after activation. Check CPU, latency, unsupported CSP errors, stop during model loading, and resource cleanup.
- [ ] Verify wake-mode waiting audio makes no network uploads. Model/runtime downloads are expected and documented.

## providers and deployment

- [x] With developer-supplied credentials, run Groq transcription and validated Qwen plans against the reference host. Verified with a known spoken WAV fixture and live browser execution.
- [ ] Run a local Whisper server and Ollama with an installed model. Repeat navigation, form filling, and registered actions.
- [ ] Disable cloud networking in local-only mode. Verify inference continues or reports an error without fallback.
- [ ] Deploy the Worker example with host authentication and rate limits. Check requests from the allowed origin and rejected origins.
- [ ] Run the production Node reference deployment over HTTPS with real host-origin configuration.

## accessibility and interface

- [ ] With VoiceOver or NVDA, navigate the widget, submit a typed command, review and approve a plan, and inspect results.
- [ ] With a person who relies on speech input, test initial activation, correction, cancellation, and recovery without repeated pointer input.
- [ ] Check voice operation at 200% zoom and with a reduced-motion preference.
- [ ] Confirm both themes have legible text, input boundaries, focus, and error states.

These checks are intentionally unchecked until performed with the corresponding environment. See automated verification results for the checks that can run without credentials or physical audio hardware.

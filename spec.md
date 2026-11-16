# The Voice

## Problem Statement

People should be able to operate a web application by explaining what they want to do. Long forms, repeated navigation, and workflows spread across screens create friction. For people with motor disabilities, repeatedly clicking, typing, or holding a microphone button can prevent independent use altogether.

Developers currently have to connect speech recognition, application context, command interpretation, interface control, and feedback themselves. The Voice should make that integration practical without requiring developers to send their application's data through infrastructure we operate.

## Solution

Provide a permissively licensed, developer-installed framework for voice control of React host applications. Ship an accessible default widget and a headless API. The developer owns configuration, backend deployment, AI credentials, and any retained conversation data. No hosted The Voice account or dashboard is required.

Combine a generated development-time capability map, live interface discovery, and developer-registered actions. Support onboarding and form filling, navigation and dashboard operations, and multi-step workflows across screens. These are all release requirements, not alternative demo scopes.

Support push-to-talk, hands-free sessions, and wake-phrase activation as configurable voice modes. Maintain conversational context for follow-ups. Support cloud and locally hosted AI through independent provider interfaces. Begin with English and major desktop browsers.

## User Stories

1. As a developer, I want to install The Voice in my React application, so that users can operate it by speech.
2. As a developer, I want integration examples for Vite and Next.js, so that I can adopt it in an existing application.
3. As a developer, I want a setup CLI, so that I can configure the integration without assembling every piece manually.
4. As a developer, I want to review setup changes before they overwrite existing code, so that installation is predictable.
5. As a developer, I want to choose an execution policy during setup, so that automatic control is an explicit decision.
6. As a developer, I want an accessible ready-made widget, so that I can provide a usable interface immediately.
7. As a developer, I want hooks and observable state for a custom interface, so that voice control fits my product.
8. As a developer, I want configuration and model credentials under my control, so that I do not depend on a hosted The Voice account.
9. As a developer, I want to deploy the backend on Cloudflare Workers or Node, so that it fits my infrastructure.
10. As a developer, I want to choose cloud transcription and interpretation providers independently, so that I can change one without replacing the framework.
11. As a developer, I want locally hosted transcription and interpretation options, so that I can keep processing within infrastructure I control.
12. As a developer, I want a generated capability map, so that users can discover features on screens they have not visited.
13. As a developer, I want to correct and supplement generated capabilities, so that inference errors do not block adoption.
14. As a developer, I want builds to refresh generated capabilities while preserving overrides, so that voice control adapts when features change.
15. As a developer, I want to register actions with validated inputs and results, so that custom workflows can be executed reliably.
16. As a developer, I want per-action confirmation requirements, so that consequential operations receive appropriate approval.
17. As a developer, I want control over what page context is shared with AI providers, so that sensitive parts of my app remain excluded.
18. As a user, I want to fill an onboarding form by describing myself, so that I do not have to enter each field manually.
19. As a user, I want the assistant to ask for missing or ambiguous information, so that it does not guess important values.
20. As a user, I want to navigate, filter, select, and inspect dashboard content by speech, so that I can operate the application without repeated pointer input.
21. As a user, I want to complete a request spanning multiple screens, so that I can describe the outcome instead of every interaction.
22. As a user, I want follow-ups such as 'assign it to Sarah' to retain relevant context, so that I do not repeat the original request.
23. As a user, I want ambiguous people, records, and controls clarified, so that the assistant acts on the correct target.
24. As a user, I want a push-to-talk option, so that recording happens when I choose.
25. As a user with limited motor control, I want a hands-free session, so that each turn does not require another physical action.
26. As a user, I want a wake-phrase option, so that I can activate requests by speech while that mode is enabled.
27. As a user, I want visible microphone state and a clear way to stop listening, so that I understand when audio is being processed.
28. As a user, I want to approve consequential operations, so that spoken interpretation does not silently authorize unwanted effects.
29. As a user, I want a preview of bulk or consequential multi-step changes, so that I can inspect the actions and affected targets.
30. As a user, I want to cancel active work, so that subsequent steps stop when I change my mind.
31. As a user, I want accurate completed, failed, skipped, and unverified results, so that I know what actually happened.
32. As a user, I want independent steps to continue after a failure, so that useful work can finish when it remains valid.
33. As a user, I want visual and spoken feedback appropriate to my voice mode, so that I can follow progress and answer questions.
34. As a user, I want to override spoken feedback, so that voice control also works in shared spaces.
35. As a user, I want keyboard access and screen-reader-compatible feedback, so that speech is an additional accessible interaction method.
36. As a user, I want an editable typed alternative when microphone access fails, so that a speech failure does not strand the interaction.
37. As a developer, I want session-only context by default, so that conversation history is not retained accidentally.
38. As a developer, I want optional persistence in my infrastructure with retention and deletion controls, so that returning users can resume conversations when enabled.
39. As a developer, I want integration tests and honest capability diagnostics, so that I can identify unsupported controls before release.
40. As a developer, I want a permissive open-source license, so that I can inspect, modify, self-host, and use the framework commercially.

## Implementation Decisions

### Distribution and runtime

- Use TypeScript throughout, React for the UI integration, and Tailwind CSS for the supplied widget. The headless API must not require the supplied UI. Package the widget styles so adoption does not require replacing the host application's Tailwind configuration or leaking global style resets.
- Use a framework-independent orchestration core with React bindings, provider interfaces, backend request handlers, and development tooling. Keep public contracts small and typed rather than exposing the implementation's internal modules.
- Use Hono for a developer-owned backend reference implementation and portable handlers suitable for Workers and Node. Provide Vite and Next.js integration examples. Next.js microphone and DOM work runs in the client; credentials remain server-side.
- Cloudflare Workers is an orchestration/deployment option, not a promise to run Whisper or a large local LLM inside a Worker. Local inference runs as separately hosted services reachable from the developer-owned backend.
- Choose MIT as the permissive license. Final registry names and publishing credentials are operational details, not requirements for implementing and locally verifying the framework.

### Provider boundaries

- Separate transcription, request interpretation/planning, speech output, and wake-phrase detection. A project may combine providers without changing application action definitions.
- Supply a Groq transcription integration and a Groq interpretation integration. Initial documented model settings are Whisper `whisper-large-v3` and Qwen `qwen/qwen3.8-27b`; models remain configurable and availability is checked during implementation.
- Support a locally hosted Whisper transcription service and Ollama interpretation service as concrete local integrations. Document their model and hardware prerequisites. Local mode must never silently fall back to a cloud provider.
- Validate interpreted requests and plans against supported operations and parameter schemas. Model output is data, never arbitrary JavaScript or unrestricted code execution.
- Keep credentials out of the browser bundle, generated capability maps, and diagnostics. Use bounded timeouts and cancellation. Retry only when doing so cannot duplicate host effects; do not assume rotating keys increases provider entitlements.
- Picovoice is excluded. Wake-phrase support remains required; choose and validate a non-Picovoice implementation during its implementation slice. A missing usable detector must be reported as unsupported configuration, not replaced with continuous cloud transcription under the same name.

### Discovery and registered actions

- The development tool inspects supported route structures and explicit capability declarations to generate a map. Static analysis is best effort: computed routes, runtime data, and business semantics may require overrides. Do not claim arbitrary codebases can be understood automatically.
- Preserve developer-authored overrides across regeneration. Refresh generated output during development/build integration; report removed or unresolved capabilities. Do not upload source code to AI providers as part of default generation.
- The map describes available routes and operations. Live DOM inspection supplies current accessible names, roles, fields, enabled state, and relevant visible context. A generated entry is not proof that the current user may execute it.
- Respect excluded/private regions and keep submitted context limited to the current request. Exclude passwords, secrets, hidden private data, and unrelated page content by default. Developers can restrict context further. Data policies apply before a provider call, including local calls.
- Registered actions declare identity, description, input validation, availability, side-effect/confirmation metadata, execution, and a result or completion check. Prefer registered actions when they match a discovered operation.
- Resolve targets against current state immediately before execution. Ask for clarification when a name or reference is ambiguous. Unsupported custom widgets require developer annotations, adapters, or registered actions.
- Scope control to the integrated host application. Do not bypass browser isolation, host permissions, authentication, or third-party application boundaries.

### Execution and authorization

- Setup must explicitly select automatic interface control or registered-actions-required for saved changes. No action execution occurs before a valid policy is configured. In the stricter policy, discovery can navigate and populate fields but cannot submit or otherwise persist changes without registration.
- Host authorization remains authoritative. Backend handlers integrate with the host's authenticated user/session; a capability map or model plan never grants permission. Treat page content and transcripts as untrusted inputs rather than instructions capable of overriding policy.
- Confirmation defaults cover deletion, sending, purchases, and permission changes. Projects can configure policy and require confirmation per registered action. Unclassified submissions must not be assumed harmless merely because their labels sound ordinary.
- Straightforward operations can execute directly under policy. Bulk changes and consequential multi-step workflows receive a preview describing actions and affected targets, with configurable thresholds.
- Approval is bound to the presented plan, arguments, and targets. Material changes invalidate approval. Revalidate availability and authorization before acting.
- Model a workflow as validated steps with dependencies. After a failure, continue valid independent steps and skip dependent steps. Do not promise automatic rollback or atomic transactions across unrelated actions.
- Report observed completion separately from attempted execution. A successful click is not proof that a save succeeded. Registered action results and observable host state provide completion evidence; otherwise report an unverified outcome and avoid blindly retrying writes.
- Cancellation stops scheduling new steps and aborts in-flight work where supported. It cannot undo an already committed effect. Provide speech and accessible UI ways to cancel, and accurately report any step that completed during cancellation.
- Keep workflows bounded by configurable step, request, and time limits. A provider failure or unreachable target must not produce an endless execution loop.

### Conversation, audio, and accessibility

- Retain relevant entities and prior outcomes within a voice conversation, while rechecking live state before follow-up execution. Clarifications must not accidentally repeat already completed side effects.
- Support configurable push-to-talk, explicitly enabled hands-free sessions, and wake-phrase activation. Provide permission-denied, no-microphone, silence, timeout, and provider-error states, with typed input as an alternative.
- Wake-phrase and hands-free modes operate while the host application is active and browser permissions permit. Do not promise OS-level control, listening while the browser is closed, or reliable background-tab listening.
- Provide visible listening state, user-controlled stop/mute, and configurable inactivity timeout. Account for speech playback so the assistant does not interpret its own replies as commands.
- Hands-free and wake-phrase modes speak questions and results by default. Push-to-talk defaults to visual feedback. Users can override speech output. Accessible text feedback remains available in every mode.
- English-only initially. Target desktop Chrome, Edge, Firefox, and Safari, with capability detection and actionable unsupported-feature diagnostics. Browser-native speech recognition must not be the only transcription implementation.
- The default widget supports keyboard use, visible focus, accessible names, status announcements, readable errors, and usable confirmation/clarification flows. Headless documentation explains the accessibility responsibilities of a custom interface.

### Data lifecycle

- No runtime request goes to The Voice infrastructure, and no mandatory telemetry or hosted account exists.
- Use transient context by default. Optional persistence is supplied by the developer through a storage interface scoped to the authenticated user and project, with explicit retention, expiration, and deletion behavior.
- Keep only the request context necessary for the conversation. Clear transient context on session end. A shared deployment must not mix users' conversations or expose private capability data across users.
- Release raw audio after processing and do not intentionally persist it in framework storage or logs. Do not claim secure erasure of browser/network buffers. Explain that AI provider retention and processing terms are independently configured.
- Default diagnostics redact audio, transcripts, credentials, and sensitive page content. Optional developer diagnostics must make any additional capture explicit.

## Testing Decisions

- The user approved the primary seam: install the public framework into a representative host application and verify externally observable behavior with controlled AI responses. There is no existing implementation or test suite to reuse.
- Keep the host fixture capable of onboarding forms, dashboard filtering/navigation, and a multi-screen workflow with registered actions. It is a verification application, not a reduction of product scope.
- Test real public SDK/backend contracts and actual host state changes. Avoid tests that merely mirror private functions, assert prompt wording, or require a particular internal module structure.
- Cover missing information, duplicate names, disabled or stale targets, dynamic controls, generated-map refresh and override preservation, and unsupported custom widgets.
- Cover both execution policies, preview/approval binding, host authorization, untrusted page instructions, cancellation, write retry prevention, completion evidence, and independent/dependent workflow failures.
- Verify conversational follow-ups, clarification without duplicate actions, user isolation, session cleanup, optional persistence/deletion, and absence of unintended audio or sensitive-context retention.
- Exercise widget and headless consumers, including a Next.js client boundary. Check keyboard and screen-reader semantics, speech output controls, all voice modes, provider errors, and microphone-denied fallback.
- Run desktop browser integration coverage for Chromium, Firefox, and WebKit; supplement automation with documented real Chrome, Edge, Firefox, and Safari microphone/audio checks. Simulated audio and WebKit automation alone do not certify real Safari microphone behavior.
- Use a small separate provider contract suite and credentialed smoke checks for actual cloud/local transcription and validated interpretation. Record credential or hardware-dependent checks as unrun when unavailable, never as passing. Use English audio fixtures and task outcomes rather than claims of model accuracy from documentation.
- Validate the backend reference deployment on both Workers and Node. Confirm that local-only configuration makes no cloud inference requests and that missing optional models produce clear diagnostics.
- A slice is complete when its demonstrated behavior and relevant checks pass. The release is complete only when all required workflows, voice modes, integrations, documentation, and compatibility checks are accounted for.

## Out of Scope

- A hosted project dashboard, billing platform, Slack/email integrations, feedback boards, automated issue fixing, or pull-request generation from Unified.
- Multilingual or mixed-language support in the initial release.
- Guaranteed mobile browser support, native mobile/desktop apps, browser extensions, OS-level control, or automation of unrelated websites.
- Universal automatic support for every custom interface, hidden business workflow, or dynamically generated route without developer integration.
- Picovoice integrations and further competitor research.
- Training an original foundation model, automatically downloading/running a large model on every end user's device, or running large local inference inside a Worker.
- Automatic rollback of arbitrary completed operations, universal undo, or an atomic transaction covering unrelated workflows.
- A mandatory database, mandatory analytics service, or mandatory account on infrastructure operated by The Voice.

## Further Notes

- The user confirmed the product definition and testing approach after the grilling session. This local document is the requested specification; do not publish a duplicate specification to an external tracker automatically.
- Unified is a reference for browser audio capture, Groq transcription, and validated structured responses. Its constrained form-generation feature is not an existing general-purpose execution engine to assume we can reuse unchanged.
- Official implementation references: [Hono runtimes](https://hono.dev/docs/getting-started/basic), [Cloudflare Worker limits](https://developers.cloudflare.com/workers/platform/limits/), [Groq models](https://console.groq.com/docs/models), [Groq speech-to-text](https://console.groq.com/docs/speech-to-text), [Whisper server](https://github.com/ggml-org/whisper.cpp/tree/master/examples/server), and [Ollama structured outputs](https://ollama.com/blog/structured-outputs). Recheck provider/runtime details when implementing.
- Non-Picovoice wake-phrase implementation and real-browser local-model performance remain technical validation tasks, not reasons to silently omit required modes. Do not claim these capabilities have been verified during ideation.
- Ticket publication location is not yet configured. Propose local Markdown tickets first, in dependency order, and obtain approval of the breakdown before creating them. This follows the requested to-tickets workflow without assuming authorization for a particular external tracker.

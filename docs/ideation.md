# Product decisions

Status: grilling complete. The user confirmed the shared product definition and testing approach. The final specification is in spec.md.

- Integrations combine automatic interface discovery with developer-registered actions.
- Required capabilities include form filling and onboarding, dashboard navigation and operations, and multi-step workflows across screens. None of these is excluded in favor of a narrow demo.
- Interaction retains conversational context for follow-ups and clarifications. Projects can configure push-to-talk, hands-free sessions, and wake-phrase activation.
- Capability discovery combines a development-time map with live interface inspection.
- Development tooling generates the capability map; developers review it and provide corrections or additions. Subsequent builds refresh generated discovery.
- Projects configure confirmation rules; defaults confirm consequential actions such as deletion, sending, purchases, and permission changes. Individual registered actions can require confirmation.
- Easy integration and speech-based access for people with motor disabilities are core goals.
- The product is an installable framework in the developer's codebase, without a mandatory hosted account, dashboard, or runtime through our servers. This supersedes the original hosted-platform direction.
- The developer owns the backend and can choose cloud AI providers or locally hosted models. Local hosting does not imply execution on each end user's device.
- Cloud AI is the easiest setup path; local models are an explicit deployment option.
- Projects choose between automatic execution of discovered controls and requiring registered actions for changes to saved data. Setup requires an explicit policy choice before execution is enabled.
- Spoken feedback follows activation mode: hands-free and wake-phrase modes speak questions and results; push-to-talk defaults to visual feedback. Users can override this, and accessible text feedback is always available.
- After a workflow step fails, execution may continue for independent steps; steps depending on the failure stop. Results must distinguish completed, failed, and skipped work.
- Straightforward requests execute directly subject to confirmation rules. Bulk changes and consequential multi-step workflows receive a plan preview, with developer-configurable thresholds. Approval covers the presented actions and targets; material changes require renewed approval.
- Conversation context is session-only by default. Developers may configure persistence in their infrastructure and define retention. The framework discards raw audio after processing; AI provider retention is a separate boundary to document.
- Initial speech input, command interpretation, and responses are English-only. Multilingual support is deferred.
- Initial browser compatibility targets Chrome, Edge, Firefox, and Safari on desktop. Mobile browser support is deferred.
- Picovoice integrations are excluded at the user's request. Wake-word support remains required, with implementation choice unresolved.
- Competitor research was stopped at the user's request. Continue product ideation without further competitor investigation.
- Distribution is open source with a permissive license, allowing inspection, modification, self-hosting, and commercial use. Exact license remains an implementation choice.
- Ship an accessible default widget plus a headless API exposing hooks and state for custom host interfaces.
- TypeScript, React, and Tailwind CSS are required. The confirmed architecture uses a portable Hono backend suitable for developer-owned Workers or Node deployments, with separately hosted local inference when selected.
- After grilling: agree on the shared understanding, write spec.md using to-spec, then create implementation tickets using to-tickets.

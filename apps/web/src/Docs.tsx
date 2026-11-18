import { useEffect, useState } from "react";
import { SharedLayoutBg } from "./components/motion/shared-layout-bg";
import { AgentPageTools } from "./components/AgentPageTools";
import { CopyCode, Icon } from "./App";
import "./docs-code.css";
import Prism from "prismjs";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-json";
const sections = [
  ["start", "start here"],
  ["backend", "backend & testing"],
  ["integration", "React integration"],
  ["actions", "registered actions"],
  ["providers", "AI providers"],
  ["discovery", "discovery & CLI"],
  ["voice-modes", "voice modes"],
  ["policy", "execution & approvals"],
  ["privacy", "privacy & persistence"],
  ["deployment", "deployment"],
  ["agents", "AI agents & MCP"],
];
function Code({ children }: { children: string }) {
  const language = children.trim().startsWith("{")
    ? "json"
    : /\b(import|export|const|return)\b/.test(children)
      ? "tsx"
      : "bash";
  const highlighted = Prism.highlight(
    children,
    Prism.languages[language],
    language,
  );
  return (
    <div className="docs-code">
      <pre>
        <code
          className={`language-${language}`}
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      </pre>
      <CopyCode code={children} />
    </div>
  );
}
export default function Docs() {
  const [active, setActive] = useState(location.hash.slice(1) || "start");
  useEffect(() => {
    const headings = sections.map(([id]) => ({
      id,
      heading: document.querySelector<HTMLElement>(`#${id} h2`)!,
    }));
    let frame = 0;
    const update = () => {
      frame = 0;
      const readingLine = Math.min(innerHeight * 0.3, 240);
      let current = "start";
      for (const { id, heading } of headings) {
        if (heading.getBoundingClientRect().top <= readingLine) current = id;
      }
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2)
        current = sections.at(-1)![0];
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(document.querySelector(".docs-article")!);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return (
    <div className="docs-layout">
      <aside className="docs-sidebar">
        <span className="mono">the voice / documentation</span>
        <nav aria-label="Documentation sections">
          <SharedLayoutBg
            className="docs-nav-items"
            activeKey={active}
            inset={0}
            pillClassName="docs-nav-highlight"
          >
          {sections.map(([id, label]) => (
            <a
              href={`#${id}`}
              key={id}
              data-shared-key={id}
              aria-current={active === id ? "location" : undefined}
            >
              {label}
            </a>
          ))}
          </SharedLayoutBg>
        </nav>
        <a
          href="https://github.com/romeirofernandes/thevoice"
          className="text-link"
        >
          view source <Icon name="github" size={16} />
        </a>
        <span className="docs-version mono">v0.1.0 / MIT licensed</span>
      </aside>
      <article className="docs-article">
        <AgentPageTools />
        <div className="docs-intro">
          <span className="mono">a voice for every interface</span>
          <h1>
            built in your app.
            <br />
            <em>owned by you.</em>
          </h1>
          <p>
            The Voice connects spoken intent to your application’s controls and
            registered actions. You own the backend, the provider configuration,
            and the data.
          </p>
        </div>
        <section id="start">
          <h2>start here.</h2>
          <p>
            To try it right now, click Speak now at the bottom-right. A widget opens
            in the bottom-right corner. Choose Scroll down and watch this page
            move, or use the microphone to say it yourself. Click the microphone
            again to finish your recording.
          </p>
          <p>
            Try scrolling, finding text, and opening pages from the widget.
            Forms and business workflows use your own application’s controls
            and registered actions.
          </p>
          <p>
            This repository is the source distribution. Build and run it locally
            before integrating the packages into another app. Registry
            publication is a separate release step.
          </p>
          <Code>
            {
              "git clone https://github.com/romeirofernandes/thevoice.git\ncd thevoice\nnpm install\nnpm run build\nnpm run dev"
            }
          </Code>
          <p>
            Open <code>http://127.0.0.1:5173</code>. The page widget works with
            suggested typed commands without credentials. For speech and
            open-ended interpretation, configure a provider on the backend.
          </p>
          <Code>
            {
              "cp .env.example .env\n# Set VOICE_PROVIDER=groq and GROQ_API_KEYS in .env\n# Or choose VOICE_PROVIDER=local and your model endpoints\nnpm run dev"
            }
          </Code>
          <div className="docs-callout">
            No account on The Voice is required. Provider accounts, model
            downloads, and inference costs belong to the providers you choose.
          </div>
        </section>
        <section id="backend">
          <h2>backend & testing.</h2>
          <p>
            Run <code>npm run dev</code> from the repository root. This starts
            the frontend on port 5173 and the Hono API on port 8787. Open the
            home page to test voice control; the API port serves API requests.
          </p>
          <Code>
            {
              "npm run dev\n# Frontend: http://127.0.0.1:5173\n# Backend status: http://127.0.0.1:8787/api/config"
            }
          </Code>
          <p>
            The runnable backend is in <code>apps/web/server.ts</code>. The
            reusable backend package is <code>packages/server</code>. The
            frontend proxies audio and planning requests to that API. Provider
            credentials belong in the backend environment.
          </p>
          <p>
            Click Speak now, say “scroll down,” then tap the microphone
            again to finish. You can also type “find installation” or
            “scroll to the bottom.” The backend transcribes and plans; the
            browser SDK operates the host application.
          </p>
          <p>
            Opening a page without a visible link works when its route is
            present in the generated capability map or registered routes.
            Regenerate the map when adding pages. Unknown server-only URLs and
            custom controls need explicit integration.
          </p>
        </section>
        <section id="integration">
          <h2>React integration.</h2>
          <p>
            For hosted voice, <a href="/dashboard">create a project in the dashboard</a> and run its install command in your app.
            The widget ships with your regular deployment and the build refreshes its capability index.
            The self-hosted command below adds production API routes to a supported app.
          </p>
          <Code>{"npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice init --deploy"}</Code>
          <p>
            For supported entry points, the installer mounts VoiceLayer inside your
            router and creates production API routes and signed voice sessions.
            It asks for your Groq key in the terminal without showing it, saves
            it in .env.local, and generates .env.voice.example.
            Use --deploy to link Vercel, upload server secrets, and deploy.
            Existing business APIs keep their own authentication.
            The generated layer uses your Next App Router or detected BrowserRouter
            for navigation.
          </p>
          <p>
            VoiceAssistant is the floating widget with settings, captions,
            shortcuts, and optional device preferences. This minimal example
            works on the current page; use the generated layer to include your
            discovered routes. The backend endpoints are required as well.
          </p>
          <Code>{`"use client";
import { useMemo, type ReactNode } from "react";
import { VoiceAssistant, browserHost, voiceClient } from "@thevoice/react";
import "@thevoice/react/styles.css";

export function VoiceLayer({ children }: { children: ReactNode }) {
  const transport = useMemo(() => voiceClient(), []);
  const options = useMemo(() => ({
    policy: "automatic" as const,
    host: browserHost({ includeValues: false }),
    planner: transport.planner,
  }), [transport]);
  return (
    <VoiceAssistant options={options}
      transcribe={transport.transcribe}>
      {children}
    </VoiceAssistant>
  );
}`}</Code>
          <p>
            For an existing integration, use the update command below. It preserves
            host files, so adapt any custom voice component as well. Follow the host
            component library and theme provider for every supported mode. Map
            --tv-bg, --tv-fg, --tv-muted, --tv-line and --tv-accent to its tokens.
            Mount the assistant once above route changes, not once per page.
          </p>
          <Code>{"npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice update"}</Code>
          <p>For a previous incomplete generated setup, run repair instead. It preserves custom layers and reports conflicts.</p>
          <Code>{"npx --yes --package https://thevoice-ecru.vercel.app/downloads/romeirofernandes-thevoice-0.2.0.tgz thevoice repair"}</Code>
          <p>
            Use <code>useVoice()</code> to build a custom interface: it exposes
            state, submit, approve through the controller, cancel, activation
            mode, recording status, speech controls, and microphone level. Your
            custom UI remains responsible for labels, focus, status
            announcements, and keyboard access.
          </p>
        </section>
        <section id="actions">
          <h2>registered actions.</h2>
          <p>
            Register business operations with a schema and an execution result.
            The host action must enforce the current user’s permissions. Return
            verified success only after observing the actual result.
          </p>
          <Code>{`import { z } from "@thevoice/core";\nimport { browserHost } from "@thevoice/react";\n\nconst host = browserHost({\n  actions: [{\n    id: "create-project",\n    name: "Create a project",\n    input: z.object({ name: z.string().min(1).max(80) }),\n    consequential: true,\n    execute: async (input, signal) => {\n      const { name } = input as { name: string };\n      const response = await fetch("/api/projects", {\n        method: "POST",\n        headers: { "Content-Type": "application/json" },\n        body: JSON.stringify({ name }),\n        signal,\n      });\n      if (!response.ok) throw new Error("Project was not created.");\n      const project = await response.json();\n      return {\n        verified: Boolean(project.id),\n        evidence: "Project created.",\n        data: { id: project.id },\n      };\n    },\n  }],\n});`}</Code>
          <p>
            The API above is part of your application. The Voice does not supply
            a projects database. Ordinary discovered clicks return an unverified
            result because a click alone cannot prove that a save succeeded.
          </p>
          <p>
            Stable <code>data-voice-id</code> attributes improve targeting.
            Custom controls can use registered actions rather than relying on
            inferred DOM interaction.
          </p>
        </section>
        <section id="providers">
          <h2>your AI providers.</h2>
          <p>
            Transcription and planning are independently replaceable.
            Credentials stay on your server. Use Groq for a cloud deployment, or
            separately host Whisper and Ollama for a local-infrastructure
            deployment.
          </p>
          <Code>{`import { createVoiceApp, groqProviders } from "@thevoice/server";\n\nconst voice = createVoiceApp({\n  allowedOrigins: ["https://your-app.example"],\n  authenticate: async (request) => {\n    // Replace this with your existing authenticated session lookup.\n    const session = await getHostSession(request);\n    return session\n      ? { userId: session.userId, projectId: session.projectId }\n      : null;\n  },\n  providers: groqProviders({\n    apiKeys: process.env.GROQ_API_KEYS!.split(","),\n    transcriptionModel: "whisper-large-v3",\n    model: "qwen/qwen3.8-27b",\n  }),\n});\n// Mount with your Hono app: app.route("/api/voice", voice);`}</Code>
          <p>
            <code>getHostSession</code> is your host application’s
            authentication hook, not a built-in function. There is deliberately
            no permissive default authentication handler.
          </p>
          <Code>{`import { localProviders, combineProviders } from "@thevoice/server";\n\nconst local = localProviders({\n  whisperUrl: "http://127.0.0.1:8080/inference",\n  ollamaUrl: "http://127.0.0.1:11434",\n  model: "qwen3:8b",\n});\n// Choose independently when needed:\n// combineProviders(local, groqProviders({ apiKey: key }))`}</Code>
          <p>
            The Whisper endpoint must accept multipart audio and return JSON
            with a text field. For whisper.cpp, install FFmpeg and start
            whisper-server with --convert so browser WebM and MP4 recordings are
            accepted. Ollama must have the selected model installed. Endpoint
            availability, model quality, and hardware performance must be
            checked on your deployment. Local mode never falls back to Groq
            automatically.
          </p>
        </section>
        <section id="discovery">
          <h2>discovery & the CLI.</h2>
          <p>
            Live discovery reads visible, labelled standard controls.
            Development-time discovery finds supported literal routes and
            explicit action declarations. It does not infer arbitrary business
            semantics or execute your source code.
          </p>
          <Code>
            {
              "npm run build\nnpm exec -w @thevoice/cli -- thevoice scan\nnpm exec -w @thevoice/cli -- thevoice scan --write\n# Run the installed CLI inside a host project:\nnpx --no-install thevoice scan --write\nnpx --no-install thevoice watch\n# Installer already ran init; do not run init twice."
            }
          </Code>
          <p>
            Initialization previews a client VoiceLayer, backend factory, and
            configuration files before applying them. Mount the generated layer
            around your app and mount the backend factory with your existing
            authentication. It refuses to overwrite existing setup. Scanning
            writes <code>voice.capabilities.json</code>; overrides live
            separately in <code>voice.overrides.json</code>. A null override
            removes a generated capability.
          </p>
          <p>
            Import generated route entries into{" "}
            <code>{"browserHost({ routes })"}</code> and supply your router
            adapter. Map entries for actions describe discovery; the
            corresponding executable action still needs registration. Dynamic
            routes and custom widgets need explicit integration.
          </p>
        </section>
        <div className="docs-knowledge">
          <h2>project knowledge.</h2>
          <p>
            Supply createVoiceApp.retrieveContext to answer project questions.
            projectContext searches explicitly supplied documents and checks
            each document's allowed(identity) function before selecting text.
            Use your existing permission-filtered search service for large projects.
            Source files are not searched automatically at runtime. General answers
            use short, direct sentences; strict ASD-STE100 compliance is not verified.
          </p>
          <Code>{`import { projectContext } from "@thevoice/server";

const retrieveContext = projectContext([{
  id: "overview",
  text: "Your actual product purpose and available features.",
  allowed: identity => Boolean(identity.userId),
}]);
// Pass retrieveContext to createVoiceApp with your host authentication.`}</Code>
        </div>
        <section id="voice-modes">
          <h2>two ways to speak.</h2>
          <p>
            VoiceAssistant is voice-only. Use a keyboard shortcut: hold and release
            to send, or press once to record and again to send. Wake phrase mode
            ends on a configured pause or finish phrase. The compact widget shows
            real microphone waveforms during capture and the SHDR-14 orb while
            processing. Response text stays visible; spoken replies use natural summaries.
            Settings stay behind an explicit button. There is no command text box.
          </p>
          <Code>{`<VoiceAssistant\n  options={options}\n  settings={{\n  activation: "keyboard",\n  keybinding: "Alt+v",\n  keybindingBehavior: "hold",\n  }}\n>\n  {children}\n</VoiceAssistant>\n// Or activation: "wake-phrase", wakePhrase: "hey voice",\n// silenceMs: 1400, stopPhrase: "over".`}</Code>
          <p>
            The local wake recognizer downloads Whisper Tiny English weights on
            first activation and uses browser WebAssembly in a worker. It
            recognizes three-second chunks, so it is heavier and slower than a
            dedicated keyword model. Say “hey voice,” wait for the recording
            state, then speak the command.
          </p>
          <p>
            Model loading uses Hugging Face and jsDelivr; waiting microphone
            audio stays on the device. Strict Content Security Policies must
            allow the worker, model, and runtime assets. You can inject a custom{" "}
            <code>WakeDetector</code> to own that integration completely.
            Picovoice is not used.
          </p>
          <p>
            VoiceAssistant speaks results by default, with a preference to mute. Users can change sound settings. Sessions stop
            after inactivity, and a spoken “stop” or “cancel” stops captured
            work. Browser permissions and initial activation still require a
            user interaction. Closed-browser or guaranteed background listening
            is not supported.
          </p>
        </section>
        <section id="policy">
          <h2>execution & approvals.</h2>
          <p>
            Choose <code>registered</code> to require registered actions for
            persistent changes, or <code>automatic</code> to allow discovered
            button activation with confirmation. Without an explicit policy, the
            controller will not initialize.
          </p>
          <p>
            Consequential actions require approval by default. Plans with four
            or more steps also receive a preview; configure{" "}
            <code>previewThreshold</code> and per-action confirmation rules for
            your app. Approval is bound to current capability state. If the page
            changes before approval, the user must review a new request.
          </p>
          <p>
            Dependency failures skip dependent steps while valid independent
            steps continue. Unverified operations do not count as successful
            prerequisites. Cancellation stops subsequent work and aborts
            supported in-flight requests, but cannot undo a completed change.
          </p>
          <p>
            Project authorization belongs to your host backend. The reference
            rate limiter is per-process; distributed production deployments
            should additionally enforce their own shared quotas and abuse
            controls.
          </p>
        </section>
        <section id="privacy">
          <h2>privacy & persistence.</h2>
          <p>
            The Voice operates without our servers. Audio goes to your selected
            transcription provider; the transcript and selected application
            context go to your interpretation provider. Local transcription
            alone does not make cloud interpretation private.
          </p>
          <p>
            Mark sensitive regions with <code>data-voice-private</code>, supply
            an exclusion selector, or disable field values using{" "}
            <code>includeValues: false</code>. Password and hidden input
            controls are excluded by default. Treat any visible content you
            allow as potentially submitted to the chosen model.
          </p>
          <p>
            Conversation context is transient by default. Optional persistence
            uses a developer-supplied storage adapter with <code>load</code>,{" "}
            <code>save</code>, and <code>delete</code>. Scope storage to the
            authenticated user and project, and configure retention explicitly.
            Remount the provider with a new React key when the authenticated
            identity or project changes, so the old conversation cannot carry
            over.
          </p>
          <Code>{`const options = {\n  // policy, host, planner ...\n  persistence: {\n    storage: yourAuthenticatedStorageAdapter,\n    scope: projectId + ":" + userId,\n    retentionMs: 24 * 60 * 60 * 1000,\n  },\n};\n// Restore: controller.restore()\n// Delete context: controller.clear()`}</Code>
          <p>
            The framework does not intentionally store raw audio or log
            transcripts. Provider retention is separate. A developer-owned
            server is not automatically the end user’s device. The site widget’s
            anonymous session cookie only scopes the website demo and must
            not replace your production authentication.
          </p>
        </section>
        <section id="deployment">
          <h2>deploy where you work.</h2>
          <p>
            Hono handlers work in Node or Cloudflare Workers. The Node reference
            app serves the built site and API together. Use HTTPS for browser
            microphone access outside localhost.
          </p>
          <Code>
            {
              "npm run check\nNODE_ENV=production npm run start\n# Set ALLOWED_ORIGINS to the actual HTTPS origin.\n# Set PORT when your host assigns one."
            }
          </Code>
          <p>
            For Workers, inject bindings into a factory returning{" "}
            <code>createVoiceApp</code>, mount it in your host Hono application,
            and export its fetch handler. Serve the landing separately as static
            assets. Workers orchestrate requests; large local models run on a
            separately provisioned machine.
          </p>
          <p>
            The repository includes a Workers deployment example and a Next.js
            client/router integration example. They must be wired to your
            existing authentication and application backend.
          </p>
        </section>
        <section id="agents">
          <h2>give your agent the context.</h2>
          <p>
            Use Copy page for AI to get this guide as an integration prompt,
            with code snippets included. Open Markdown gives you a plain-text
            version.
          </p>
          <p>
            For repeat use, connect the read-only MCP server. Build it from this
            checkout, then use the configuration below with your actual absolute
            path.
          </p>
          <Code>{"npm run build --workspace @thevoice/mcp"}</Code>
          <Code>
            {JSON.stringify(
              {
                mcpServers: {
                  "the-voice": {
                    command: "node",
                    args: [
                      "/absolute/path/to/thevoice/packages/mcp/dist/stdio.js",
                    ],
                  },
                },
              },
              null,
              2,
            )}
          </Code>
          <p>
            Ask your agent to use get_integration_guide or search_docs, read
            thevoice://docs/integration, or use the integrate_the_voice prompt.
            It provides integration knowledge; your host app still owns
            execution and permissions. No API key is needed for the MCP itself.
          </p>
        </section>
      </article>
    </div>
  );
}

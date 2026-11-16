import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import gsap from "gsap";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowUpRight01Icon,
  ArrowRight01Icon,
  ArrowDown01Icon,
  GithubIcon,
  Menu01Icon,
  Cancel01Icon,
  Copy01Icon,
  CheckmarkCircle02Icon,
  Mic01Icon,
} from "@hugeicons/core-free-icons";
import { AsciiArt } from "./components/AsciiArt";
import { ThemeToggle } from "./components/ThemeToggle";
import { MagneticButton } from "./components/motion/button/magnetic";
const Playground = lazy(() => import("./Playground"));
const Docs = lazy(() => import("./Docs"));
const Dissolve = lazy(() =>
  import("./components/ui/scroll-dissolve-reveal").then((m) => ({
    default: m.ScrollDissolveReveal,
  })),
);
class ArtBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <img className="dissolve-fallback" src="/art/speech.jpg" alt="" />
    ) : (
      this.props.children
    );
  }
}
const repo = "https://github.com/romeirofernandes/thevoice";
export function Icon({
  name = "arrow",
  size = 18,
}: {
  name?: "arrow" | "right" | "down" | "github" | "mic" | "copy" | "check";
  size?: number;
}) {
  const icons = {
    arrow: ArrowUpRight01Icon,
    right: ArrowRight01Icon,
    down: ArrowDown01Icon,
    github: GithubIcon,
    mic: Mic01Icon,
    copy: Copy01Icon,
    check: CheckmarkCircle02Icon,
  };
  return <HugeiconsIcon icon={icons[name]} size={size} />;
}
export function Brand() {
  return (
    <a className="brand" href="/" aria-label="The Voice home">
      <span className="brand-mark" aria-hidden="true">
        {[12, 22, 30, 18, 10].map((h, i) => (
          <i key={i} style={{ height: h }} />
        ))}
      </span>
      <span>
        the voice<span className="brand-period">.</span>
      </span>
    </a>
  );
}
function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <Brand />
      <nav
        className={open ? "nav-links is-open" : "nav-links"}
        aria-label="Main navigation"
      >
        <a href="/#how-it-works" onClick={() => setOpen(false)}>
          the framework
        </a>
        <a href="/docs">
          documentation <span>↗</span>
        </a>
        <a href={repo} target="_blank" rel="noreferrer">
          GitHub <span>↗</span>
        </a>
      </nav>
      <div className="header-actions">
        <ThemeToggle />
        <a className="nav-cta" href="/playground">
          try the playground <Icon />
        </a>
        <button
          className="menu-button icon-button"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <HugeiconsIcon icon={open ? Cancel01Icon : Menu01Icon} size={22} />
        </button>
      </div>
    </header>
  );
}
export function CopyCode({
  code,
  children,
}: {
  code: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="copy-code"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
      aria-label={copied ? "Copied command" : "Copy command"}
    >
      <span>{children || code}</span>
      <Icon name={copied ? "check" : "copy"} size={16} />
      <span className="sr-only" role="status">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
function Reveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const animation = gsap.fromTo(
      el,
      { y: 48, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.9, ease: "power3.out", paused: true },
    );
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          animation.play();
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      animation.revert();
    };
  }, []);
  return (
    <div ref={ref} className={`reveal-content ${className}`}>
      {children}
    </div>
  );
}
function Hero() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const context = gsap.context(() => {
      gsap.fromTo(
        "[data-hero-enter]",
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.1, stagger: 0.095, ease: "power3.out" },
      );
    }, ref);
    return () => context.revert();
  }, []);
  return (
    <section className="hero" ref={ref} data-enter="">
      <div className="hero-art" aria-hidden="true">
        <img src="/art/creation.jpg" alt="" fetchPriority="high" />
      </div>
      <div className="hero-topline" data-hero-enter>
        <span>
          <i className="live-dot" /> open source. human first.
        </span>
        <span className="mono">a framework for React / v0.1</span>
      </div>
      <h1 className="hero-title" data-hero-enter>
        a voice for
        <br />
        <span className="title-second">
          every <em>interface.</em>
          <span className="title-asterisk" aria-hidden="true">
            ✳
          </span>
        </span>
      </h1>
      <div className="hero-fingertip" aria-hidden="true">
        <span className="fingertip-dot" />
        <span className="fingertip-label mono">human → computer</span>
      </div>
      <div className="hero-bottom" data-hero-enter>
        <p>
          Give people a way to use your app
          <br /> with their voice. Keep the whole thing
          <br className="desktop-break" /> in your own codebase.
        </p>
        <div className="hero-action-block">
          <MagneticButton
            strength={0.16}
            className="button button-accent"
            onClick={() => location.assign("/playground")}
          >
            try the playground <Icon />
          </MagneticButton>
          <a className="text-link" href="/docs">
            or, read the docs <Icon name="right" size={15} />
          </a>
        </div>
      </div>
      <div className="hero-footer mono">
        <span>built for humans. controlled by you.</span>
        <a href="#how-it-works">
          scroll to make contact <Icon name="down" size={14} />
        </a>
      </div>
    </section>
  );
}
function ProductPreview() {
  const [tab, setTab] = useState<"navigate" | "fill" | "workflow">("navigate");
  const examples = {
    navigate: {
      command: "“show me the overdue tasks”",
      title: "your project",
      rows: [
        "design the voice interface",
        "write the integration guide",
        "ship the first release",
      ],
      result: "Filter updated. 3 overdue tasks.",
    },
    fill: {
      command: "“i’m Alex, a designer in a team of five”",
      title: "a little about you",
      rows: ["name / Alex", "role / designer", "team size / 5"],
      result: "3 fields filled. Ready for your review.",
    },
    workflow: {
      command: "“create Launch, invite Sarah, add a task”",
      title: "launch",
      rows: ["project created", "Sarah invited", "first task added"],
      result: "3 actions completed.",
    },
  };
  const data = examples[tab];
  return (
    <div className="product-preview app-frame">
      <div className="preview-top">
        <span className="window-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="mono">your-app.local</span>
        <span className="preview-lock">↗</span>
      </div>
      <div className="preview-body">
        <aside className="preview-sidebar">
          <span className="preview-project-logo">
            p<span>®</span>
          </span>
          <span className="sidebar-line active" />
          <span className="sidebar-line" />
          <span className="sidebar-line short" />
          <span className="sidebar-line" />
          <span className="sidebar-line short" />
        </aside>
        <div className="preview-content">
          <div className="preview-page-header">
            <span className="mono">workspace / overview</span>
            <span className="preview-avatar">a</span>
          </div>
          <h3>
            {data.title}
            <span className="preview-count">03</span>
          </h3>
          <div className="preview-rows">
            {data.rows.map((row, i) => (
              <div key={row}>
                <span
                  className={
                    tab === "workflow" ? "task-check completed" : "task-check"
                  }
                >
                  {tab === "workflow" ? "✓" : ""}
                </span>
                <span>{row}</span>
                <span className="task-tag">
                  {tab === "navigate"
                    ? "overdue"
                    : tab === "fill"
                      ? "filled"
                      : "done"}
                </span>
                <span className="task-person">{["a", "s", "a"][i]}</span>
              </div>
            ))}
          </div>
          <div className="preview-voice">
            <div className="preview-voice-heading">
              <span className="brand-mark mini" aria-hidden="true">
                {[7, 14, 20, 11, 6].map((h, i) => (
                  <i key={i} style={{ height: h }} />
                ))}
              </span>
              <strong>the voice</strong>
              <span className="mono">listening to intent</span>
            </div>
            <p key={tab}>{data.command}</p>
            <div className="preview-result">
              <span>✓</span>
              {data.result}
            </div>
          </div>
        </div>
      </div>
      <div
        className="preview-tabs"
        role="tablist"
        aria-label="Voice workflow examples"
      >
        {(["navigate", "fill", "workflow"] as const).map((value, i) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
          >
            <span className="mono">0{i + 1}</span>{" "}
            {value === "navigate"
              ? "navigate an app"
              : value === "fill"
                ? "fill a form"
                : "run a workflow"}
            <Icon name="arrow" size={14} />
          </button>
        ))}
      </div>
    </div>
  );
}
function Framework() {
  return (
    <section className="framework section-pad" id="how-it-works">
      <div className="section-label mono">
        <span>01 / the framework</span>
        <span>less clicking. more doing.</span>
      </div>
      <Reveal className="section-heading-row">
        <h2>
          your app.
          <br />
          <em>their words.</em>
        </h2>
        <p>
          Forms, dashboards, entire workflows.
          <br />
          People say what they need. Your app
          <br />
          does the work, on your terms.
        </p>
      </Reveal>
      <Reveal>
        <ProductPreview />
      </Reveal>
      <div className="section-tail">
        <p>
          React components. Registered actions.
          <br />A voice interface that belongs in your app.
        </p>
        <a className="text-link" href="/playground">
          try it for yourself <Icon />
        </a>
      </div>
    </section>
  );
}
function DissolveSection() {
  const [visible, setVisible] = useState(false);
  const [ascii, setAscii] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "700px" },
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <section className="contact-section" ref={ref}>
      <div className="contact-heading">
        <span className="mono">02 / a different kind of connection</span>
        <button
          className="ascii-toggle mono"
          aria-pressed={ascii}
          onClick={() => setAscii(!ascii)}
        >
          {ascii ? "view engraving" : "view ASCII art"}{" "}
          <span aria-hidden="true">↗</span>
        </button>
        <h2>
          the distance between
          <br />
          <em>intent and action.</em>
        </h2>
      </div>
      <div className="contact-visual" aria-hidden="true">
        {visible ? (
          <Suspense
            fallback={
              <img
                className="dissolve-fallback"
                src="/art/creation.jpg"
                alt=""
              />
            }
          >
            <ArtBoundary>
              <Dissolve
                imageFront="/art/creation.jpg"
                imageBack="/art/speech.jpg"
                containerClassName="dissolve-container"
                className="dissolve-stage"
              />
            </ArtBoundary>
          </Suspense>
        ) : (
          <img className="dissolve-fallback" src="/art/creation.jpg" alt="" />
        )}
      </div>
      {ascii ? <AsciiArt source="/art/speech.jpg" /> : null}
      <div className="contact-copy">
        <span className="contact-plus">+</span>
        <p>
          A microphone should open a door.
          <br />
          Especially when a mouse can’t.
        </p>
        <span className="mono">accessibility is the reason.</span>
      </div>
    </section>
  );
}
const features = [
  {
    n: "01",
    title: "your infrastructure.",
    body: "Your backend. Your API keys. Cloud models or local inference. We never sit between you and your users.",
    detail: "Groq / Whisper / Ollama",
    art: "infrastructure",
  },
  {
    n: "02",
    title: "an app that understands.",
    body: "Live interface discovery meets a generated capability map. Register actions for the things only your app knows.",
    detail: "discover → register → execute",
    art: "discovery",
  },
  {
    n: "03",
    title: "permission before action.",
    body: "Preview bulk changes. Confirm consequential actions. See what completed, what failed, and what never ran.",
    detail: "your policy, enforced",
    art: "approval",
  },
];
function FeatureArt({ type }: { type: string }) {
  if (type === "infrastructure")
    return (
      <div className="infra-art">
        <span className="infra-user mono">your user</span>
        <span className="infra-line" />
        <span className="infra-core">
          <span className="brand-mark mini">
            {[8, 15, 22, 13, 7].map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </span>
        </span>
        <span className="infra-line" />
        <div className="infra-providers mono">
          <span>cloud</span>
          <span>local</span>
        </div>
      </div>
    );
  if (type === "discovery")
    return (
      <div className="discovery-art mono">
        <div>
          <span>↳</span> /projects <b>route</b>
        </div>
        <div>
          <span>↳</span> createProject() <b>action</b>
        </div>
        <div>
          <span>↳</span> “project name” <b>field</b>
        </div>
      </div>
    );
  return (
    <div className="approval-art">
      <span className="mono">ready for your review</span>
      <div>
        <span className="tiny-check">✓</span> move 3 tasks to next week
      </div>
      <span className="approval-button">
        approve changes <span>↗</span>
      </span>
    </div>
  );
}
function Ownership() {
  return (
    <section className="ownership section-pad">
      <div className="section-label mono">
        <span>03 / built to belong to you</span>
        <span>MIT licensed</span>
      </div>
      <Reveal className="section-heading-row">
        <h2>
          your codebase.
          <br />
          <em>your call.</em>
        </h2>
        <p>
          Install a framework, not a dependency
          <br />
          on somebody else’s platform.
          <br />
          Everything important stays yours.
        </p>
      </Reveal>
      <div className="feature-grid">
        {features.map((feature) => (
          <Reveal className="feature" key={feature.n}>
            <span className="mono feature-number">/{feature.n}</span>
            <FeatureArt type={feature.art} />
            <h3>{feature.title}</h3>
            <p>{feature.body}</p>
            <span className="feature-detail mono">{feature.detail}</span>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
function Install() {
  const [tab, setTab] = useState("React");
  return (
    <section className="install section-pad" id="installation">
      <div className="section-label mono">
        <span>04 / make it yours</span>
        <span>TypeScript, all the way down</span>
      </div>
      <Reveal className="install-layout">
        <div>
          <h2>
            a few lines.
            <br />
            <em>a whole new way in.</em>
          </h2>
          <p>
            Keep your UI. Add a voice.
            <br />
            Start with our widget, or build your own
            <br />
            with the headless API.
          </p>
          <a className="button button-ink" href="/docs">
            read the integration guide <Icon />
          </a>
        </div>
        <div className="code-window">
          <div className="code-tabs">
            {["React", "Next.js"].map((value) => (
              <button
                key={value}
                aria-pressed={value === tab}
                onClick={() => setTab(value)}
              >
                {value}
              </button>
            ))}
            <span className="mono">app.tsx</span>
          </div>
          <pre>
            <code>
              {tab === "Next.js" ? (
                <span className="code-string">{'"use client";\n\n'}</span>
              ) : null}
              <span className="code-keyword">import</span>
              {" { VoiceProvider, VoiceWidget }\n  "}
              <span className="code-keyword">from</span>{" "}
              <span className="code-string">{'"@thevoice/react"'}</span>
              {";\n\n"}
              <span className="code-keyword">export default function</span>
              {" App() {\n  "}
              <span className="code-keyword">return</span>
              {" (\n    <"}
              <span className="code-tag">VoiceProvider</span>
              {"\n      options={voiceOptions}\n      transcribeEndpoint="}
              <span className="code-string">{'"/api/voice/transcribe"'}</span>
              {"\n    >\n      <YourApp />\n      <"}
              <span className="code-tag">VoiceWidget</span>
              {" />\n    </"}
              <span className="code-tag">VoiceProvider</span>
              {">\n  );\n}"}
            </code>
          </pre>
          <div className="code-install">
            <span className="mono">$</span>
            <CopyCode code="npx thevoice init --policy registered">
              npx thevoice init <span>↵</span>
            </CopyCode>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
function Faq() {
  const questions = [
    [
      "will this work with my existing app?",
      "The Voice is built for React, including Vite and Next.js. It discovers standard controls and routes. Custom widgets and business operations can expose registered actions.",
    ],
    [
      "where does the audio go?",
      "To the transcription provider you configure through your backend. Choose Groq for cloud processing, or host Whisper locally. The Voice has no hosted runtime receiving your users’ data.",
    ],
    [
      "does it need a mouse to get started?",
      "Browser permission still needs an initial interaction. Once enabled, hands-free and wake-phrase modes let people continue by speech. Keyboard and typed controls remain available.",
    ],
    [
      "does every action happen automatically?",
      "You choose an execution policy during setup. Consequential actions require confirmation by default, and bulk changes get a plan preview. Your app’s own authorization remains authoritative.",
    ],
    [
      "is it really open source?",
      "Yes. The framework is MIT licensed. You can inspect it, modify it, self-host it, and use it commercially. AI providers have their own terms and costs.",
    ],
  ];
  return (
    <section className="faq section-pad">
      <div className="section-label mono">
        <span>05 / a few good questions</span>
      </div>
      <div className="faq-layout">
        <Reveal>
          <h2>
            before you
            <br />
            <em>say hello.</em>
          </h2>
        </Reveal>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <span aria-hidden="true">+</span>
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
function Footer() {
  return (
    <footer className="footer section-pad">
      <div className="footer-top">
        <span className="mono">
          a little less friction. a little more freedom.
        </span>
        <a className="text-link" href={repo}>
          get the source <Icon />
        </a>
      </div>
      <a className="footer-wordmark" href="/playground">
        say <em>hello.</em>
        <span aria-hidden="true">↗</span>
      </a>
      <div className="footer-bottom mono">
        <span>the voice © {new Date().getFullYear()}</span>
        <span>
          made by <a href="https://github.com/romeirofernandes">romeiro</a>
        </span>
        <a href="/docs#privacy">privacy by architecture ↗</a>
        <a href="/docs#credits">art & code credits ↗</a>
      </div>
    </footer>
  );
}
function Landing() {
  return (
    <>
      <Hero />
      <Framework />
      <DissolveSection />
      <Ownership />
      <Install />
      <Faq />
      <Footer />
    </>
  );
}
export default function App() {
  useEffect(() => {
    const keys = () => {
      document.documentElement.dataset.keyboard = "true";
    };
    const pointer = () => {
      delete document.documentElement.dataset.keyboard;
    };
    document.addEventListener("keydown", keys);
    document.addEventListener("pointerdown", pointer);
    return () => {
      document.removeEventListener("keydown", keys);
      document.removeEventListener("pointerdown", pointer);
    };
  }, []);
  const route = location.pathname;
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="page-loading" role="status">
              opening the voice…
            </div>
          }
        >
          {route.startsWith("/playground") ? (
            <Playground />
          ) : route.startsWith("/docs") ? (
            <Docs />
          ) : (
            <Landing />
          )}
        </Suspense>
      </main>
    </>
  );
}

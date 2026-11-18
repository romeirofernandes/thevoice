import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useId,
  useState,
  type ReactNode,
} from "react";
import gsap from "gsap";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  StopIcon,
  ArrowDown01Icon,
  GithubIcon,
  Menu01Icon,
  Cancel01Icon,
  Copy01Icon,
  CheckmarkCircle02Icon,
  Mic01Icon,
} from "@hugeicons/core-free-icons";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { SiteVoice, useOpenVoice } from "./components/SiteVoice";
import { SmoothScroll } from "./components/SmoothScroll";
import { ThemeToggle } from "./components/ThemeToggle";
import { ActionSwapBlurIcon, ActionSwapBlurText } from "./components/motion/action-swap-blur";
import { MagneticButton } from "./components/motion/button/magnetic";
const Docs = lazy(() => import("./Docs"));
const Dissolve = lazy(() =>
  import("./components/ui/scroll-dissolve-reveal").then((m) => ({
    default: m.ScrollDissolveReveal,
  })),
);
class ArtBoundary extends Component<
  { children: ReactNode; fallback?: string },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <img
        className="dissolve-fallback"
        src={this.props.fallback ?? "/art/creation.jpg"}
        alt=""
      />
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
  name?:
    "arrow" | "right" | "down" | "github" | "mic" | "stop" | "copy" | "check";
  size?: number;
}) {
  const icons = {
    arrow: ArrowRight01Icon,
    stop: StopIcon,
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
  const landing = location.pathname === "/";
  const [scrolled, setScrolled] = useState(window.scrollY > 0);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 0);
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <header
      className={`site-header ${landing ? "is-landing" : ""} ${scrolled ? "is-scrolled" : ""}`}
    >
      <Brand />
      <nav
        className={open ? "nav-links is-open" : "nav-links"}
        aria-label="Main navigation"
      >
        <a href="/#how-it-works" onClick={() => setOpen(false)}>
          the framework
        </a>
        <a href="/dashboard">dashboard</a>
        <a href="/docs">
          documentation <span></span>
        </a>
        <a href={repo} target="_blank" rel="noreferrer">
          github <span></span>
        </a>
      </nav>
      <div className="header-actions">
        <ThemeToggle />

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
      <span className="copy-feedback">
        <ActionSwapBlurIcon value={copied ? "copied" : "copy"}>
          <Icon name={copied ? "check" : "copy"} size={16} />
        </ActionSwapBlurIcon>
        <ActionSwapBlurText value={copied ? "copied" : "copy"}>
          {copied ? "Copied" : "Copy"}
        </ActionSwapBlurText>
      </span>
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
    const parts = Array.from(
      el.querySelectorAll(
        ":scope > h2, :scope > h3, :scope > p, :scope > .feature-illustration, :scope > div > h2, :scope > div > p, :scope > div > a.button, :scope > .code-window, :scope > div > details",
      ),
    );
    const targets = parts.length
      ? parts
      : Array.from(el.children).length > 1
        ? Array.from(el.children)
        : [el];
    targets.forEach((target) => target.setAttribute("data-reveal-part", ""));
    const animation = gsap.fromTo(
      targets,
      { y: 28, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.75,
        stagger: 0.1,
        ease: "power3.out",
        paused: true,
      },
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
  const openVoice = useOpenVoice();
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
      <div className="hero-topline" data-hero-enter>
        <span>
          <i className="live-dot" /> open source. human first.
        </span>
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
            onClick={openVoice}
          >
            Speak now
          </MagneticButton>
          <a className="text-link" href="/docs">
            or, read the docs <Icon name="right" size={15} />
          </a>
        </div>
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
        <span className="preview-lock"></span>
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
          </button>
        ))}
      </div>
    </div>
  );
}
function HeroExperience() {
  const openVoice = useOpenVoice();
  const track = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, (y) =>
    Math.max(0, 1 - y / (innerHeight * 0.5)),
  );
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  const [theme, setTheme] = useState(
    document.documentElement.dataset.theme || "light",
  );
  useEffect(() => {
    const observer = new MutationObserver(() =>
      setTheme(document.documentElement.dataset.theme || "light"),
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  const front =
    theme === "dark"
      ? "/art/hero-readable-dark.jpg"
      : "/art/hero-readable-light.jpg";
  const back =
    theme === "dark"
      ? "/art/speech-clean-dark.jpg"
      : "/art/speech-clean-light.jpg";
  return (
    <div
      className={`hero-scroll hero-experience ${reduced ? "is-static" : ""}`}
      ref={track}
    >
      {!reduced && (
        <div className="experience-visual" aria-hidden="true">
          <img className="experience-fallback" src={front} alt="" />
          <ArtBoundary fallback={front}>
            <Suspense fallback={null}>
              <Dissolve
                key={theme}
                imageFront={front}
                imageBack={back}
                scrollTargetRef={track}
                fromPageTop
                preserveColor
                frontCenter={
                  theme === "dark" ? [0.4958, 0.4905] : [0.4972, 0.4882]
                }
                containerClassName="experience-dissolve"
                className="experience-stage"
              />
            </Suspense>
          </ArtBoundary>
        </div>
      )}
      <motion.div
        className="experience-hero"
        style={{ opacity: reduced ? 1 : heroOpacity }}
      >
        {reduced && (
          <img className="experience-static-image" src={front} alt="" />
        )}
        <Hero />
      </motion.div>
      <section
        className="intent-transition experience-next"
        aria-label="Voice makes room for more people"
      >
        {reduced && (
          <img className="experience-static-image" src={back} alt="" />
        )}
        <div className="experience-copy">
          <h2>
            less friction.
            <br />
            <em>more freedom.</em>
          </h2>
          <p>
            A microphone should open a door.
            <br />
            Especially when a mouse can’t.
          </p>
          <button className="text-link portrait-cta" onClick={openVoice}>
            try it for yourself <Icon name="right" />
          </button>
        </div>
      </section>
    </div>
  );
}
function Framework() {
  return (
    <section className="framework section-pad" id="how-it-works">
      <div className="framework-layout">
        <Reveal className="framework-copy">
          <h2>
            your app.
            <br />
            <em>their words.</em>
          </h2>
          <p>
            Forms, dashboards, entire workflows. People say what they need. Your
            app does the work, on your terms.
          </p>
        </Reveal>
        <Reveal className="framework-browser">
          <ProductPreview />
        </Reveal>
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
  return (
    <div className="feature-illustration">
      <img
        src={`/art/${type}.png`}
        alt=""
        width="1280"
        height="1280"
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
function Ownership() {
  return (
    <section className="ownership section-pad">
      <div className="section-label mono">
        <span>Built for your app</span>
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
        <span>Get started</span>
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
            read the integration guide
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
            <a className="mono" href="/dashboard">
              get your install command <span aria-hidden="true">↵</span>
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <div className="faq-item">
      <h3>
        <button
          id={`${id}-trigger`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen(!open)}
        >
          {question}
          <span aria-hidden="true">+</span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`${id}-panel`}
            role="region"
            aria-labelledby={`${id}-trigger`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              duration: reduced ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="faq-answer"
          >
            <p>{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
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
        <span>Questions</span>
      </div>
      <Reveal className="faq-layout">
        <div>
          <h2>
            before you
            <br />
            <em>say hello.</em>
          </h2>
        </div>
        <div>
          {questions.map(([q, a]) => (
            <FaqItem key={q} question={q} answer={a} />
          ))}
        </div>
      </Reveal>
    </section>
  );
}
function Footer() {
  const openVoice = useOpenVoice();
  return (
    <footer className="footer section-pad">
      <div className="footer-top">
        <a className="text-link" href={repo}>
          Get the source
        </a>
      </div>
      <button className="footer-wordmark" onClick={openVoice}>
        say <em>hello.</em>
        <span aria-hidden="true">↗</span>
      </button>
      <div className="footer-bottom">
        <span>the voice © {new Date().getFullYear()}</span>
        <a href="/docs#privacy">Privacy</a>
        <span className="crafted-by">
          crafted by{" "}
          <a href="https://romeiro.dev" target="_blank" rel="noreferrer">
            romeiro’s
          </a>{" "}
          agents
        </span>
      </div>
    </footer>
  );
}
function Landing() {
  return (
    <>
      <HeroExperience />
      <Framework />
      <Ownership />
      <Install />
      <Faq />
      <Footer />
    </>
  );
}
export default function App() {
  useEffect(() => {
    document.documentElement.removeAttribute("data-app-loading");
  }, []);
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
    <SiteVoice>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SmoothScroll />
      <Header />
      <main id="main" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="page-loading" role="status">
              opening the voice…
            </div>
          }
        >
          {route.startsWith("/docs") ? (
            <Docs />
          ) : (
            <Landing />
          )}
        </Suspense>
      </main>
    </SiteVoice>
  );
}

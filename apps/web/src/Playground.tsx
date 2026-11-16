import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  browserHost,
  VoiceProvider,
  useVoice,
  localWakeDetector,
  type RegisteredAction,
} from "@thevoice/react";
import { httpPlanner, z, type VoiceOptions } from "@thevoice/core";
import { Icon } from "./App";
import "./playground.css";
import { Checkbox } from "./components/motion/checkbox";
import SpeakingWaveform from "./components/SpeakingWaveform";
import GlideSelect from "./components/ui/GlideSelect";
import type { VoiceMode, Step } from "@thevoice/core";
type Task = { id: string; title: string; owner: string; overdue: boolean };
type HostState = {
  page: string;
  filter: "all" | "overdue";
  projects: string[];
  selected: string;
  people: string[];
  tasks: Task[];
  profile: { name: string; role: string; teamSize: string };
};
const initial: HostState = {
  page: "tasks",
  filter: "all",
  projects: ["the renaissance"],
  selected: "the renaissance",
  people: ["Alex"],
  tasks: [
    {
      id: "1",
      title: "design the voice interface",
      owner: "Alex",
      overdue: true,
    },
    {
      id: "2",
      title: "write the integration guide",
      owner: "Alex",
      overdue: true,
    },
    {
      id: "3",
      title: "test keyboard navigation",
      owner: "Sarah",
      overdue: false,
    },
    { id: "4", title: "ship the first release", owner: "Alex", overdue: true },
  ],
  profile: { name: "", role: "Designer", teamSize: "" },
};
const suggestions = [
  "show me the overdue tasks",
  "create a project called Launch, invite Sarah, and add a task called Plan the launch",
  "Open onboarding and fill out my profile: I’m Alex, a designer in a team of five",
  "assign it to Sarah",
];
function describeStep(step: Step) {
  const value = String(
    step.args.name ?? step.args.title ?? step.args.value ?? "",
  );
  const names: Record<string, string> = {
    "create-project": `Create project “${value}”`,
    "invite-person": `Add ${value} to the workspace`,
    "create-task": `Add task “${value}”`,
    "delete-project": "Delete the selected project",
    "assign-task": `Assign the task to ${value}`,
  };
  return (
    names[step.target] ??
    `${step.operation === "navigate" ? "Open" : step.operation === "fill" ? "Fill" : "Update"} ${step.target.replaceAll("-", " ")}`
  );
}
function VoicePanel({ provider }: { provider: string }) {
  const voice = useVoice();
  const [text, setText] = useState("");
  const busy = ["planning", "executing", "approval"].includes(
    voice.state.status,
  );
  const lastRequest = [...voice.state.history]
    .reverse()
    .find((turn) => turn.role === "user")?.content;
  const examples = [
    { label: "Show overdue tasks", request: suggestions[0] },
    { label: "Fill out my profile", request: suggestions[2] },
    { label: "Run a project workflow", request: suggestions[1] },
  ];
  const recording = voice.audioStatus === "listening";
  return (
    <aside className="play-voice-panel" data-thevoice="">
      <h2>Your request</h2>
      <p>Speak naturally. You can navigate, fill forms, or complete a task.</p>
      <div className="voice-input-card">
        <form
          className="simple-command-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !text.trim() ||
              busy ||
              recording ||
              voice.audioStatus === "transcribing"
            )
              return;
            const request = text;
            setText("");
            void voice.submit(request);
          }}
        >
          <div className="unified-speech-input">
            <label className="sr-only" htmlFor="play-command">
              Your request
            </label>
            <textarea
              id="play-command"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                recording ? "" : "For example, show me the overdue tasks"
              }
              disabled={busy}
              readOnly={
                recording ||
                voice.audioStatus === "loading" ||
                voice.audioStatus === "transcribing"
              }
              className={recording ? "is-listening" : ""}
              rows={3}
              maxLength={4000}
            />
            {recording && (
              <div className="unified-waveform-overlay">
                <SpeakingWaveform level={voice.level} />
              </div>
            )}
            <div className="unified-input-toolbar">
              <button
                type="button"
                className={`unified-mic ${recording ? "is-recording" : ""}`}
                aria-label={
                  recording
                    ? "Finish recording"
                    : voice.active
                      ? "Stop listening"
                      : "Start voice input"
                }
                aria-pressed={recording || voice.active}
                disabled={
                  !voice.active &&
                  !recording &&
                  ((busy && voice.state.status !== "approval") ||
                    voice.audioStatus === "loading" ||
                    voice.audioStatus === "transcribing")
                }
                onClick={() => void voice.toggleRecording()}
              >
                <Icon
                  name={recording || voice.active ? "stop" : "mic"}
                  size={20}
                />
              </button>
            </div>
          </div>
          <p className="record-help" aria-live="polite">
            {recording
              ? "Recording. Stop when you’re finished."
              : voice.audioStatus === "transcribing"
                ? "Transcribing your recording…"
                : voice.audioStatus === "loading"
                  ? "Opening the microphone…"
                  : voice.active
                    ? "Listening for your next request."
                    : "Type a request, or use the microphone."}
          </p>
          <button
            className="button button-ink"
            aria-label="Send request"
            disabled={
              busy ||
              recording ||
              voice.audioStatus === "loading" ||
              voice.audioStatus === "transcribing" ||
              !text.trim()
            }
          >
            Send request
          </button>
        </form>
        <details className="voice-settings">
          <summary>Voice settings</summary>
          <div className="voice-setting-row">
            <span>Activation</span>
            <GlideSelect
              options={[
                { value: "push-to-talk", label: "Click to speak" },
                { value: "hands-free", label: "Hands-free" },
                { value: "wake-phrase", label: "Wake phrase" },
              ]}
              value={voice.mode}
              onChange={(value) => voice.setMode(value as VoiceMode)}
              ariaLabel="Activation mode"
              size="lg"
              menuWidth={195}
              surfaceColor="var(--surface)"
              textColor="var(--ink)"
              accentColor="var(--accent)"
              highlightColor="var(--line)"
            />
          </div>
          <Checkbox
            checked={voice.spoken}
            onCheckedChange={voice.setSpoken}
            label="Read replies aloud"
          />
        </details>
      </div>
      {voice.audioError ? (
        <p className="voice-error" role="alert">
          {voice.audioError}
        </p>
      ) : null}
      {lastRequest ? (
        <div className="request-feedback">
          <span>You asked</span>
          <p>{lastRequest}</p>
        </div>
      ) : null}
      <p className="tv-message simple-status" role="status" aria-live="polite">
        {voice.state.status === "idle" ? "" : voice.state.message}
      </p>
      {voice.state.status === "approval" && voice.state.plan ? (
        <div className="simple-approval">
          <h3>Review before continuing</h3>
          <ol>
            {voice.state.plan.steps.map((step) => (
              <li key={step.id}>{describeStep(step)}</li>
            ))}
          </ol>
          <div>
            <button
              className="button button-accent"
              onClick={() => void voice.controller.approve()}
            >
              Approve plan
            </button>
            <button className="plain-button" onClick={voice.cancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {voice.state.results.length ? (
        <ul className="tv-results simple-results">
          {voice.state.results.map((result) => (
            <li key={result.step.id}>
              <span aria-hidden="true">
                {result.status === "completed" ? "✓" : "·"}
              </span>
              {result.message}
            </li>
          ))}
        </ul>
      ) : null}
      {busy && voice.state.status !== "approval" ? (
        <button className="plain-button" onClick={voice.cancel}>
          Stop request
        </button>
      ) : null}
      <div className="suggestions">
        <h3>Try an example</h3>
        {examples.map((example) => (
          <button
            key={example.label}
            aria-label={example.request}
            disabled={busy}
            onClick={() => void voice.submit(example.request)}
          >
            {example.label}
          </button>
        ))}
      </div>
      <p className="provider-note">
        {provider === "sandbox"
          ? "Example mode. Connect a provider to use the microphone."
          : "Voice is ready. Powered by your Groq connection."}
      </p>
    </aside>
  );
}
function PlaygroundApp({ provider }: { provider: string }) {
  const [state, setState] = useState<HostState>(() => structuredClone(initial));
  const stateRef = useRef(state);
  stateRef.current = state;
  const root = useRef<HTMLDivElement>(null);
  const update = (fn: (value: HostState) => HostState) =>
    flushSync(() => setState(fn));
  const options = useMemo<VoiceOptions>(() => {
    const actions: RegisteredAction[] = [
      {
        id: "filter-tasks",
        name: "Filter tasks",
        description: "Show all tasks or only overdue tasks.",
        input: z.object({ filter: z.enum(["all", "overdue"]) }),
        consequential: false,
        execute: (args) => {
          const { filter } = args as { filter: "all" | "overdue" };
          update((s) => ({ ...s, filter }));
          return {
            verified: stateRef.current.filter === filter,
            evidence: `Showing ${filter === "all" ? "all" : "overdue"} tasks.`,
          };
        },
      },
      {
        id: "create-project",
        name: "Create a project",
        input: z.object({ name: z.string().trim().min(1).max(80) }),
        consequential: true,
        execute: (args) => {
          const { name } = args as { name: string };
          if (
            stateRef.current.projects.some(
              (p) => p.toLowerCase() === name.toLowerCase(),
            )
          )
            throw new Error("A project with that name already exists.");
          update((s) => ({
            ...s,
            projects: [...s.projects, name],
            selected: name,
            page: "projects",
          }));
          return {
            verified: stateRef.current.projects.includes(name),
            evidence: `Created project ${name}.`,
            data: { name },
          };
        },
      },
      {
        id: "invite-person",
        name: "Invite a person",
        description:
          "Adds a person to this local workspace; does not send real email.",
        input: z.object({ name: z.string().trim().min(1).max(80) }),
        execute: (args) => {
          const { name } = args as { name: string };
          if (stateRef.current.people.includes(name))
            return {
              verified: true,
              evidence: `${name} is already in this workspace.`,
            };
          update((s) => ({ ...s, people: [...s.people, name] }));
          return {
            verified: stateRef.current.people.includes(name),
            evidence: `Added ${name} to the local workspace.`,
          };
        },
      },
      {
        id: "create-task",
        name: "Create a task",
        input: z.object({ title: z.string().trim().min(1).max(150) }),
        execute: (args) => {
          const { title } = args as { title: string };
          const id = crypto.randomUUID();
          update((s) => ({
            ...s,
            tasks: [...s.tasks, { id, title, owner: "Alex", overdue: false }],
          }));
          return {
            verified: stateRef.current.tasks.some((t) => t.id === id),
            evidence: `Added task ${title}.`,
          };
        },
      },
      {
        id: "assign-task",
        name: "Assign the first visible task",
        input: z.object({ name: z.enum(["Alex", "Sarah"]) }),
        execute: (args) => {
          const { name } = args as { name: string };
          const target = stateRef.current.tasks.find(
            (t) => stateRef.current.filter === "all" || t.overdue,
          );
          if (!target) throw new Error("No task is available.");
          update((s) => ({
            ...s,
            tasks: s.tasks.map((t) =>
              t.id === target.id ? { ...t, owner: name } : t,
            ),
          }));
          return {
            verified:
              stateRef.current.tasks.find((t) => t.id === target.id)?.owner ===
              name,
            evidence: `Assigned ${target.title} to ${name}.`,
          };
        },
      },
      {
        id: "delete-project",
        name: "Delete selected project",
        description:
          "Deletes the currently selected project in this local workspace.",
        input: z.object({}),
        execute: () => {
          const name = stateRef.current.selected;
          if (!name) throw new Error("No project selected.");
          update((s) => ({
            ...s,
            projects: s.projects.filter((p) => p !== name),
            selected: s.projects.find((p) => p !== name) ?? "",
          }));
          return {
            verified: !stateRef.current.projects.includes(name),
            evidence: `Deleted ${name}.`,
          };
        },
      },
      {
        id: "fill-profile",
        name: "Fill onboarding profile",
        description: "Populate the profile for review without saving it.",
        input: z.object({
          name: z.string().max(80),
          role: z.enum(["Designer", "Developer"]),
          teamSize: z.string().regex(/^\d{1,4}$/),
        }),
        consequential: false,
        execute: (args) => {
          const profile = args as HostState["profile"];
          if (stateRef.current.page !== "onboarding")
            throw new Error("Open onboarding before filling the form.");
          update((s) => ({ ...s, profile }));
          return {
            verified: stateRef.current.profile.name === profile.name,
            evidence: "Profile filled for review. Nothing has been submitted.",
          };
        },
      },
    ];
    const routes = [
      { id: "route:tasks", name: "Tasks dashboard", path: "/tasks" },
      { id: "route:projects", name: "Projects", path: "/projects" },
      { id: "route:onboarding", name: "Onboarding form", path: "/onboarding" },
    ];
    const host = browserHost({
      root: () => root.current,
      actions,
      routes,
      route: () => "/" + stateRef.current.page,
      navigate: (path) => {
        const page = path.slice(1);
        if (!["tasks", "projects", "onboarding"].includes(page))
          throw new Error("Unknown screen.");
        update((s) => ({ ...s, page }));
      },
    });
    return {
      policy: "registered",
      host,
      planner: httpPlanner("/api/voice/plan"),
      previewThreshold: 4,
    };
  }, []);
  const wake = useMemo(() => localWakeDetector("hey voice"), []);
  const visibleTasks = state.tasks.filter(
    (task) => state.filter === "all" || task.overdue,
  );
  return (
    <VoiceProvider
      options={options}
      transcribeEndpoint="/api/voice/transcribe"
      wakeDetector={wake}
    >
      <div className="playground-layout">
        <VoicePanel provider={provider} />
        <div className="play-host" ref={root}>
          <div className="host-top">
            <span className="host-logo">
              studio<span>®</span>
            </span>
            <span className="host-workspace-label">Live workspace</span>
            <span className="preview-avatar">a</span>
          </div>
          <nav className="host-nav" aria-label="Sandbox navigation">
            {["tasks", "projects", "onboarding"].map((page) => (
              <button
                key={page}
                data-voice-id={`open-${page}`}
                aria-current={state.page === page ? "page" : undefined}
                onClick={() => update((s) => ({ ...s, page }))}
              >
                {page}
                <span>
                  {page === "tasks"
                    ? state.tasks.length
                    : page === "projects"
                      ? state.projects.length
                      : ""}
                </span>
              </button>
            ))}
          </nav>
          <div className="host-content">
            <div className="host-breadcrumb mono">
              {state.page === "tasks"
                ? "Tasks"
                : state.page === "projects"
                  ? "Projects"
                  : "Profile"}
            </div>
            {state.page === "tasks" ? (
              <>
                <div className="host-title-row">
                  <h2>
                    your tasks
                    <span>
                      {visibleTasks.length.toString().padStart(2, "0")}
                    </span>
                  </h2>
                  <div className="filter-label">
                    <span className="sr-only">Filter tasks</span>
                    <GlideSelect
                      options={[
                        { value: "all", label: "All tasks" },
                        { value: "overdue", label: "Overdue only" },
                      ]}
                      value={state.filter}
                      onChange={(value) =>
                        setState((s) => ({
                          ...s,
                          filter: value as HostState["filter"],
                        }))
                      }
                      ariaLabel="Filter tasks"
                      size="lg"
                      surfaceColor="var(--paper)"
                      textColor="var(--ink)"
                      accentColor="var(--accent)"
                      highlightColor="var(--line)"
                    />
                  </div>
                </div>
                <p className="host-description">
                  Your commands update this workspace. Try filtering the tasks
                  or assigning one to Sarah.
                </p>
                <div className="task-table">
                  <div className="task-table-head mono">
                    <span>task</span>
                    <span>status</span>
                    <span>owner</span>
                  </div>
                  {visibleTasks.map((task) => (
                    <div
                      className="task-table-row"
                      key={task.id}
                      data-voice-content=""
                    >
                      <span>
                        <i className="task-check" />
                        {task.title}
                      </span>
                      <span
                        className={task.overdue ? "badge overdue" : "badge"}
                      >
                        {task.overdue ? "overdue" : "on track"}
                      </span>
                      <span className="owner-badge">{task.owner}</span>
                    </div>
                  ))}
                </div>
                <button
                  className="host-add-task"
                  data-voice-id="add-task"
                  onClick={() =>
                    update((s) => ({
                      ...s,
                      tasks: [
                        ...s.tasks,
                        {
                          id: crypto.randomUUID(),
                          title: "New task",
                          owner: "Alex",
                          overdue: false,
                        },
                      ],
                    }))
                  }
                >
                  + add a task
                </button>
              </>
            ) : null}
            {state.page === "projects" ? (
              <>
                <div className="host-title-row">
                  <h2>
                    your projects
                    <span>
                      {state.projects.length.toString().padStart(2, "0")}
                    </span>
                  </h2>
                </div>
                <p className="host-description">
                  Create a project by asking the voice.
                  <br />
                  Changes stay in this playground session.
                </p>
                <div className="project-list">
                  {state.projects.map((name, i) => (
                    <button
                      key={name}
                      className={
                        name === state.selected
                          ? "project-item selected"
                          : "project-item"
                      }
                      onClick={() => update((s) => ({ ...s, selected: name }))}
                    >
                      <span className="project-symbol">
                        {name[0]?.toLowerCase()}
                      </span>
                      <span>
                        {name}
                        <small>
                          {name === state.selected
                            ? "selected project"
                            : "workspace project"}
                        </small>
                      </span>
                      <span className="mono">0{i + 1}</span>
                    </button>
                  ))}
                </div>
                <div className="people-row">
                  <span className="mono">workspace members</span>
                  {state.people.map((name) => (
                    <span key={name} className="people-chip">
                      {name}
                    </span>
                  ))}
                </div>
              </>
            ) : null}
            {state.page === "onboarding" ? (
              <>
                <div className="host-title-row">
                  <h2>a little about you</h2>
                </div>
                <p className="host-description">
                  Say it once. Review the details.
                  <br />
                  This form doesn’t send anything.
                </p>
                <form
                  className="profile-form"
                  onSubmit={(e) => e.preventDefault()}
                >
                  <label>
                    Your name
                    <input
                      data-voice-id="profile-name"
                      value={state.profile.name}
                      placeholder="e.g. Alex"
                      onChange={(e) =>
                        setState((s) => ({
                          ...s,
                          profile: { ...s.profile, name: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label>
                    Your role
                    <GlideSelect
                      options={["Designer", "Developer"]}
                      value={state.profile.role}
                      ariaLabel="Choose your role"
                      size="lg"
                      surfaceColor="var(--surface)"
                      textColor="var(--ink)"
                      highlightColor="var(--line)"
                      onChange={(role) =>
                        setState((s) => ({
                          ...s,
                          profile: { ...s.profile, role },
                        }))
                      }
                    />
                  </label>
                  <label>
                    Team size
                    <input
                      data-voice-id="profile-team"
                      type="number"
                      min="1"
                      value={state.profile.teamSize}
                      placeholder="e.g. 5"
                      onChange={(e) =>
                        setState((s) => ({
                          ...s,
                          profile: { ...s.profile, teamSize: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <p className="mono">
                    filled for your review. no automatic submission.
                  </p>
                </form>
              </>
            ) : null}
          </div>
          <div className="host-bottom mono">
            <span>
              <i className="live-dot" /> Changes stay in this session
            </span>
            <button onClick={() => setState(structuredClone(initial))}>
              Reset workspace
            </button>
          </div>
        </div>
      </div>
    </VoiceProvider>
  );
}
export default function Playground() {
  const [config, setConfig] = useState<{ provider: string } | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/config", { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw new Error("Could not connect to the backend.");
        return r.json();
      })
      .then(setConfig)
      .catch((error) => {
        if (!abort.signal.aborted) setError(error.message);
      });
    return () => abort.abort();
  }, []);
  return (
    <div className="playground-page">
      <div className="playground-heading">
        <div>
          <h1>Tell the app what to do.</h1>
          <p>Try voice control in a small, working app.</p>
        </div>
        <a href="/docs">Read the guide</a>
      </div>
      {error ? (
        <div className="connection-error" role="alert">
          <h2>the backend is offline.</h2>
          <p>
            Run <code>npm run dev</code> from the project root, then reload this
            page.
          </p>
          <button
            className="button button-ink"
            onClick={() => location.reload()}
          >
            retry connection
          </button>
        </div>
      ) : config ? (
        <PlaygroundApp provider={config.provider} />
      ) : (
        <div className="page-loading" role="status">
          connecting to your backend…
        </div>
      )}
    </div>
  );
}

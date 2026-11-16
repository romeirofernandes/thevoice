import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  browserHost,
  VoiceProvider,
  VoiceWidget,
  useVoice,
  localWakeDetector,
  type RegisteredAction,
} from "@thevoice/react";
import { httpPlanner, z, type VoiceOptions } from "@thevoice/core";
import { Icon } from "./App";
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
  "create a project called Launch, invite Sarah, and add a task",
  "I’m Alex, a designer in a team of five",
  "assign it to Sarah",
];
function VoicePanel({ provider }: { provider: string }) {
  const voice = useVoice();
  return (
    <aside className="play-voice-panel">
      <div className="play-panel-label mono">
        <span>the control room</span>
        <span className="live-dot" />
      </div>
      <h2>
        say it.
        <br />
        <em>see it happen.</em>
      </h2>
      <p>
        These controls operate the app beside you.
        <br />
        Try a request and watch its state change.
      </p>
      <VoiceWidget />
      <div className="suggestions">
        <span className="mono">a few things to try</span>
        {suggestions.map((text, i) => (
          <button
            key={text}
            disabled={["planning", "executing", "approval"].includes(
              voice.state.status,
            )}
            onClick={() => void voice.submit(text)}
          >
            <span className="mono">0{i + 1}</span>
            <span>{text}</span>
            <Icon name="arrow" size={15} />
          </button>
        ))}
      </div>
      <div className="play-provider">
        <span className="mono">
          {provider === "sandbox"
            ? "no-key sandbox"
            : `${provider} provider connected`}
        </span>
        <p>
          {provider === "sandbox"
            ? "Suggested commands use a deterministic interpreter. Configure Groq or local models for speech and open-ended requests."
            : "Audio and context are processed by the provider configured on this app’s backend."}{" "}
          <a href="/docs#providers">provider setup ↗</a>
        </p>
      </div>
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
            <span className="mono">your app, with a voice.</span>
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
                      : "↗"}
                </span>
              </button>
            ))}
          </nav>
          <div className="host-content">
            <div className="host-breadcrumb mono">workspace / {state.page}</div>
            {state.page === "tasks" ? (
              <>
                <div className="host-title-row">
                  <h1>
                    your tasks
                    <span>
                      {visibleTasks.length.toString().padStart(2, "0")}
                    </span>
                  </h1>
                  <label className="filter-label">
                    <span className="sr-only">Filter tasks</span>
                    <select
                      data-voice-id="task-filter"
                      aria-label="Filter tasks"
                      value={state.filter}
                      onChange={(e) =>
                        setState((s) => ({
                          ...s,
                          filter: e.target.value as HostState["filter"],
                        }))
                      }
                    >
                      <option value="all">all tasks</option>
                      <option value="overdue">overdue</option>
                    </select>
                  </label>
                </div>
                <p className="host-description">
                  A small workspace. Real state changes.
                  <br />
                  Tell the voice what you’d like to do.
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
                  <h1>
                    your projects
                    <span>
                      {state.projects.length.toString().padStart(2, "0")}
                    </span>
                  </h1>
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
                  <h1>a little about you</h1>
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
                    <select
                      data-voice-id="profile-role"
                      value={state.profile.role}
                      onChange={(e) =>
                        setState((s) => ({
                          ...s,
                          profile: { ...s.profile, role: e.target.value },
                        }))
                      }
                    >
                      <option>Designer</option>
                      <option>Developer</option>
                    </select>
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
              <i className="live-dot" /> live host application
            </span>
            <button onClick={() => setState(structuredClone(initial))}>
              reset workspace ↻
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
      <div className="playground-heading mono">
        <a href="/">← back to the voice</a>
        <span>the playground / a real integration</span>
        <a href="/docs">integration guide ↗</a>
      </div>
      {error ? (
        <div className="connection-error" role="alert">
          <h1>the backend is offline.</h1>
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

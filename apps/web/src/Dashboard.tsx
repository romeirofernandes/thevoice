import { useEffect, useState, type FormEvent } from "react";
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { ThemeToggle } from "./components/ThemeToggle";
import installer from "../../../packages/installer/package.json";
import "./dashboard.css";

type Project = {
  id: string;
  name: string;
  origins: string[];
  private: number;
  requests: number;
  errors: number;
  release: string | null;
  last_seen: string | null;
};
async function api<T>(path: string, method = "GET", input?: object): Promise<T> {
  const [resource, id, operation] = path.split("/");
  const query = id ? "?" + new URLSearchParams({ id, operation: operation ?? "" }) : "";
  const response = await fetch("/api/platform/" + resource + query, {
    method,
    headers: input ? { "Content-Type": "application/json" } : undefined,
    body: input ? JSON.stringify(input) : undefined,
  });
  if (response.status === 401) throw new Error("signed-out");
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "The workspace is unavailable. Try again.");
  return data;
}
export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [status, setStatus] = useState<"loading" | "signed-out" | "ready" | "error">("loading");
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [key, setKey] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const project = projects.find(item => item.id === selected);
  async function refresh() {
    try {
      const data = await api<{ projects: Project[]; endpoint: string }>("projects");
      setProjects(data.projects);
      setEndpoint(data.endpoint);
      setStatus("ready");
    } catch (error) {
      if (error instanceof Error && error.message === "signed-out") setStatus("signed-out");
      else {
        setMessage(error instanceof Error ? error.message : "Could not load projects.");
        setStatus("error");
      }
    }
  }
  useEffect(() => { document.documentElement.removeAttribute("data-app-loading"); void refresh(); }, []);
  function choose(id: string) {
    setSelected(id);
    setEditing(false);
    setKey("");
    setMessage("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const input = {
        name: String(form.get("name")),
        origins: String(form.get("origins")).split(/[,\s]+/).filter(Boolean),
        private: form.has("private"),
      };
      const result = await api<{ id?: string; key?: string }>(
        editing ? "projects/" + selected : "projects", editing ? "PATCH" : "POST", input,
      );
      await refresh();
      choose(result.id ?? selected);
      setKey(input.private ? result.key ?? "" : "");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the project.");
    } finally { setBusy(false); }
  }
  async function rotate() {
    if (!project || !window.confirm("Rotate the server key? Existing access tokens will stop working.")) return;
    setBusy(true);
    try {
      const result = await api<{ key: string }>("projects/" + project.id + "/rotate", "POST");
      setKey(result.key);
    } catch { setMessage("Could not rotate the key."); }
    finally { setBusy(false); }
  }
  async function authenticate(flow: "register" | "login") {
    setBusy(true);
    setMessage("");
    try {
      const { startRegistration, startAuthentication } = await import("@simplewebauthn/browser");
      const options = await api<PublicKeyCredentialCreationOptionsJSON | PublicKeyCredentialRequestOptionsJSON>("auth", "POST", { flow });
      const response = flow === "register"
        ? await startRegistration({ optionsJSON: options as PublicKeyCredentialCreationOptionsJSON })
        : await startAuthentication({ optionsJSON: options as PublicKeyCredentialRequestOptionsJSON });
      await api("auth", "POST", { flow, response });
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error && error.message !== "signed-out" ? error.message : "Could not complete sign-in.");
    } finally { setBusy(false); }
  }
  const release = location.origin + "/downloads/romeirofernandes-thevoice-" + installer.version + ".tgz";
  const command = "npx --yes --package " + release + " thevoice init --hosted " + endpoint + "/hosted/" + selected;
  return (
    <div className="voice-workspace">
      <header className="voice-workspace-header">
        <a href="/" className="voice-workspace-brand">the voice<span>.</span></a>
        <nav aria-label="Workspace">
          <a href="/docs">documentation</a>
          <ThemeToggle />
          {status === "ready" && <button onClick={async () => {
            try { await api("logout", "POST"); choose(""); setProjects([]); setStatus("signed-out"); }
            catch { setMessage("Could not sign out."); }
          }}>sign out</button>}
        </nav>
      </header>
      {status === "loading" && <p className="voice-workspace-centered" role="status">Loading your workspace…</p>}
      {status === "error" && <div className="voice-workspace-centered"><p role="alert">{message}</p><button onClick={() => void refresh()}>Try again</button></div>}
      {status === "signed-out" && <div className="voice-workspace-centered voice-workspace-signin">
        <h1>Give your app<br /><em>a voice.</em></h1>
        <p>Connect your app, install the widget, and see when it’s ready to take requests.</p>
        {message && <p role="alert">{message}</p>}
        <div className="voice-workspace-auth">
          <button disabled={busy} className="voice-workspace-primary" onClick={() => void authenticate("register")}>Create account</button>
          <button disabled={busy} onClick={() => void authenticate("login")}>Sign in with passkey</button>
        </div>
        <p>Save the passkey in a password manager you can access on your other devices.</p>
      </div>}
      {status === "ready" && <div className="voice-workspace-grid">
        <aside>
          <div className="voice-workspace-subhead">Projects <button aria-label="New project" onClick={() => choose("")}>+</button></div>
          {projects.map(item => <button className="voice-workspace-item" aria-current={item.id === selected ? "page" : undefined} key={item.id} onClick={() => choose(item.id)}>{item.name}</button>)}
        </aside>
        <div className="voice-workspace-content">
          {message && <p role="status">{message}</p>}
          {!project || editing ? <>
            <h1>{editing ? "Project settings" : "New project"}</h1>
            <p>Allow the domains where your app runs. You can add your local development origin too.</p>
            <form key={editing ? selected : "new"} onSubmit={save}>
              <label>Project name<input name="name" required maxLength={80} defaultValue={project?.name} placeholder="My app" /></label>
              <label>Allowed origins<textarea name="origins" required defaultValue={project?.origins.join("\n")} placeholder="https://app.example.com" /></label>
              <label className="voice-workspace-checkbox"><input name="private" type="checkbox" defaultChecked={!!project?.private} /> Require an app user session</label>
              <button className="voice-workspace-primary" disabled={busy}>{editing ? "Save changes" : "Create project"}</button>
              {editing && <button type="button" onClick={() => setEditing(false)}>Cancel</button>}
            </form>
          </> : <>
            <div className="voice-workspace-split"><h1>{project.name}</h1><button onClick={() => setEditing(true)}>Settings</button></div>
            <div className="voice-workspace-metrics">
              <div><span>Connection</span><strong>{project.last_seen ? "Connected" : "Awaiting first request"}</strong></div>
              <div><span>Requests this month</span><strong>{project.requests} / 500</strong></div>
              <div><span>Failed requests</span><strong>{project.errors}</strong></div>
            </div>
            <div className="voice-workspace-panel">
              <div className="voice-workspace-split"><h2>Install in your app</h2><button onClick={async () => {
                try { await navigator.clipboard.writeText(command); setMessage("Install command copied."); }
                catch { setMessage("Select and copy the command below."); }
              }}>Copy command</button></div>
              <p>Run this from your React app’s package directory, then start or deploy the app as usual.</p>
              <pre><code>{command}</code></pre>
              {project.private ? <p>Set <code>tokenEndpoint</code> in <code>voice.config.json</code> to an app endpoint that checks the signed-in user, then exchanges their ID at <code>{endpoint}/hosted/{project.id}/token</code> using the server key as a Bearer token. Return the resulting JSON to the widget.</p> : <p>Anyone visiting an allowed origin can use this project’s shared voice quota.</p>}
              {project.private && <button disabled={busy} onClick={() => void rotate()}>Rotate server key</button>}
              {key && <div><p>Save this key in your app’s server environment. It is shown here once.</p><pre><code>{key}</code></pre></div>}
            </div>
            <div className="voice-workspace-panel">
              <div className="voice-workspace-split"><h2>App connection</h2><button onClick={() => void refresh()}>Refresh</button></div>
              <p>Capability index {project.release ?? "pending"}{project.last_seen && " · " + new Date(project.last_seen).toLocaleString()}</p>
              <ul>{project.origins.map(origin => <li key={origin}>{origin}</li>)}</ul>
            </div>
          </>}
        </div>
      </div>}
    </div>
  );
}

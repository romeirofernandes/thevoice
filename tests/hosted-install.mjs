// Exercise the hosted dashboard, installer and widget against a disposable copy of a real app.
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { platformApp } from "../apps/worker/platform.ts";

const source = process.argv[2];
if (!source) throw new Error("Pass the frontend project directory to copy.");
const copy = mkdtempSync(path.join(tmpdir(), "voice-hosted-app-"));
const database = new DatabaseSync(":memory:");
for (const file of ["0001_platform.sql", "0002_passkeys.sql"]) {
  database.exec(readFileSync(path.join("apps/worker/migrations", file), "utf8"));
}
const DB = { prepare(sql) {
  return { bind(...values) {
    const statement = database.prepare(sql);
    return {
      async first() { return statement.get(...values) ?? null; },
      async all() { return { results: statement.all(...values) }; },
      async run() { return statement.run(...values); },
    };
  } };
} };
const env = { DB, SESSION_SECRET: "x".repeat(64) };
const platform = platformApp({
  async transcribe() { return "scroll down"; },
  async plan(input) {
    if (input.text !== "scroll down") throw new Error("Unexpected transcript");
    return { message: "Scrolling down.", steps: [{ id: "scroll", operation: "scroll", target: "page:current", args: { direction: "down" }, dependsOn: [] }] };
  },
});
function start(app, afterListen) {
  return new Promise(resolve => {
    const server = serve({ fetch: app, port: 0, hostname: "127.0.0.1" }, address => {
      const origin = "http://localhost:" + address.port;
      afterListen?.(origin);
      resolve({ server, origin });
    });
  });
}
const workspace = new Hono();
workspace.all("/api/platform/*", c => {
  const url = new URL(c.req.url);
  const id = url.searchParams.get("id");
  if (url.pathname === "/api/platform/projects" && id) {
    url.pathname += "/" + id + (url.searchParams.get("operation") === "rotate" ? "/rotate" : "");
  }
  return platform.fetch(new Request(url, c.req.raw), env);
});
workspace.all("/hosted/*", c => platform.fetch(c.req.raw, env));
workspace.get("/dashboard", serveStatic({ root: "./apps/web/dist", path: "dashboard/index.html" }));
workspace.use("*", serveStatic({ root: "./apps/web/dist" }));
const backend = await start(workspace.fetch, origin => { env.HOST_ORIGIN = origin; });
let browser;
let frontend;
try {
  execFileSync("rsync", ["-a", "--exclude=node_modules", "--exclude=.git", "--exclude=dist", "--exclude=.env*", "--exclude=*.pem", "--exclude=.npmrc", path.resolve(source) + "/", copy]);
  const host = new Hono();
  const staticRoot = path.join(copy, "dist");
  host.use("*", serveStatic({ root: staticRoot }));
  host.get("*", serveStatic({ root: staticRoot, path: "index.html" }));
  frontend = await start(host.fetch);
  browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const context = await browser.newContext({ permissions: ["microphone"], reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", error => console.error(error.message));
  page.on("response", response => { if (response.status() >= 400) console.error(response.status(), response.url()); });
  await page.goto(backend.origin + "/dashboard");
  const authenticator = async (browserContext, tab) => {
    const cdp = await browserContext.newCDPSession(tab);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
      protocol: "ctap2", transport: "internal", hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
    } });
  };
  await authenticator(context, page);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: "sign out" }).click({ timeout: 8000 }).catch(async error => { console.error(await page.locator("body").innerText()); throw error; });
  await page.getByRole("button", { name: "Sign in with passkey" }).click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Anatomy test");
  await page.getByRole("textbox", { name: "Allowed origins" }).fill(frontend.origin);
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByText("Awaiting first request").waitFor();
  const command = await page.locator("pre").first().textContent();
  const endpoint = command.match(/http:\/\/\S+$/)[0];

  const repo = process.cwd();
  if (process.argv[3]) {
    execFileSync("npx", ["--yes", "--package", path.resolve(process.argv[3]), "thevoice", "init", "--hosted", endpoint], { cwd: copy, stdio: "inherit" });
  } else {
    execFileSync(process.execPath, [path.join(repo, "scripts/install-into.mjs"), copy, "--hosted", endpoint], { stdio: "inherit" });
  }
  if (existsSync(path.join(copy, ".env.local"))) throw new Error("Hosted install created local credentials.");
  execFileSync("npm", ["run", "build"], { cwd: copy, stdio: "inherit" });
  const initial = JSON.parse(readFileSync(path.join(copy, "voice.capabilities.json"), "utf8"));
  const appFile = path.join(copy, "src/VoiceIndexFixture.tsx");
  writeFileSync(appFile, 'export const demo = {path:"/invoices",name:"Invoices"};\n');
  execFileSync("npm", ["run", "prebuild"], { cwd: copy, stdio: "inherit" });
  const changed = JSON.parse(readFileSync(path.join(copy, "voice.capabilities.json"), "utf8"));
  if (changed.release === initial.release || !changed.capabilities.some(route => route.path === "/invoices")) throw new Error("Index did not discover the new route.");
  rmSync(appFile);
  execFileSync("npm", ["run", "prebuild"], { cwd: copy, stdio: "inherit" });
  const restored = JSON.parse(readFileSync(path.join(copy, "voice.capabilities.json"), "utf8"));
  if (restored.release !== initial.release) throw new Error("Deleted route remained in the index.");

  const app = await context.newPage();
  await app.goto(frontend.origin);
  await app.getByRole("complementary", {name:"Voice assistant", exact:true}).waitFor();
  await app.keyboard.down("Alt");
  await app.keyboard.down("v");
  await app.locator(".tv-waveform").waitFor();
  await app.waitForFunction(() => [...document.querySelectorAll(".tv-waveform i")].some(bar => parseFloat(bar.style.height) > 5));
  await app.keyboard.up("v");
  await app.keyboard.up("Alt");
  await app.getByText("I've moved down.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Refresh" }).click();
  await page.getByText("Connected", { exact: true }).waitFor();
  await page.getByText("2 / 500", { exact: true }).waitFor();

  const id = endpoint.split("/").at(-1);
  const denied = await fetch(endpoint + "/plan", { method: "POST", headers: { Origin: "https://unregistered.example" } });
  if (denied.status !== 403) throw new Error("Foreign origin accepted.");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("checkbox", { name: "Require an app user session" }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("button", { name: "Rotate server key" }).waitFor();
  const unauthorized = await fetch(endpoint + "/plan", { method: "POST", headers: { Origin: frontend.origin } });
  if (unauthorized.status !== 401) throw new Error("Private project allowed anonymous use.");
  page.on("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Rotate server key" }).click();
  const serverKey = await page.locator("pre").nth(1).textContent();
  const token = await fetch(endpoint + "/token", { method: "POST", headers: { Authorization: "Bearer " + serverKey, "Content-Type": "application/json" }, body: JSON.stringify({ userId: "fixture-user" }) }).then(response => response.json());
  const data = new FormData();
  data.set("audio", new Blob(["fixture"], { type: "audio/webm" }), "voice.webm");
  const signed = await fetch(endpoint + "/transcribe", { method: "POST", headers: { Origin: frontend.origin, Authorization: "Bearer " + token.token }, body: data });
  if (signed.status !== 200) throw new Error("Private token failed.");
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(backend.origin + "/dashboard");
  await authenticator(other, otherPage);
  await otherPage.getByRole("button", { name: "Create account" }).click();
  await otherPage.getByRole("button", { name: "sign out" }).waitFor();
  const crossOwner = await other.request.post(backend.origin + "/api/platform/projects/" + id + "/rotate", { headers: { Origin: backend.origin } });
  if (crossOwner.status() !== 404) throw new Error("Another account could rotate a project key.");
  await other.close();
  console.log("PASS: dashboard sign-in, install, production build, index refresh, browser audio, hosted planning, connection metrics and private-project authorization.");
} finally {
  await browser?.close();
  frontend?.server.close();
  backend.server.close();
  database.close();
  rmSync(copy, { recursive: true, force: true });
}

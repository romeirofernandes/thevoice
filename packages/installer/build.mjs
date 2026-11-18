import { mkdirSync, copyFileSync, chmodSync, rmSync } from 'node:fs';
import { execFileSync } from "node:child_process";
import { fileURLToPath } from 'node:url';
const folder = fileURLToPath(new URL('./dist/', import.meta.url));
mkdirSync(folder, { recursive: true });
for (const name of ['cli.mjs', 'install.mjs', 'deploy.mjs', 'credentials.mjs', 'install-into.mjs']) copyFileSync(new URL(`../../scripts/${name}`, import.meta.url), folder + name);
copyFileSync(new URL('../../LICENSE', import.meta.url), folder + 'LICENSE');
chmodSync(folder + 'cli.mjs', 0o755);

if (process.env.npm_lifecycle_event === "prepack") {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const sdk = folder + "sdk";
  const workspaces = ["core", "react", "server", "cli"];
  const run = args => execFileSync("npm", args, { cwd: root, stdio: "inherit" });
  rmSync(sdk, { recursive: true, force: true });
  mkdirSync(sdk);
  run(["run", "build", ...workspaces.flatMap(name => ["--workspace", "@thevoice/" + name])]);
  for (const name of workspaces) run(["pack", "--workspace", "@thevoice/" + name, "--pack-destination", sdk]);
}

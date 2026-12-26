// Puts the installable package next to the site, so one command works before and without npm.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync } from "node:fs";
const { version } = JSON.parse(readFileSync("../../packages/usethevoice/package.json", "utf8"));
execFileSync("npm", ["pack", "--silent", "--workspace", "usethevoice", "--pack-destination", "apps/web/dist"], { cwd: "../..", stdio: "inherit" });
copyFileSync(`dist/usethevoice-${version}.tgz`, "dist/i");
copyFileSync("../../docs/agent-guide.md", "dist/llms-full.txt");

// Keeps the package next to the site too, for anyone who installed it from here before it was on npm.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import "./docs.mjs";
const { version } = JSON.parse(readFileSync("../../packages/usethevoice/package.json", "utf8"));
execFileSync("npm", ["pack", "--silent", "--workspace", "usethevoice", "--pack-destination", "apps/web/dist"], { cwd: "../..", stdio: "inherit" });
copyFileSync(`dist/usethevoice-${version}.tgz`, "dist/i");
copyFileSync("../../packages/usethevoice/SKILL.md", "dist/skill.md");
// The page's words go into the HTML, for readers and crawlers that don't run scripts.
const { page } = await import("./.prerender/prerender.js");
const html = readFileSync("dist/index.html", "utf8");
writeFileSync("dist/index.html", html.replace('<div id="root"></div>', () => `<div id="root">${page()}</div>`));
rmSync(".prerender", { recursive: true });

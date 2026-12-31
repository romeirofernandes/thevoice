// Keeps the package next to the site too, for anyone who installed it from here before it was on npm.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { contents, writeForAgents } from "./docs.mjs";
writeForAgents();
const { version } = JSON.parse(readFileSync("../../packages/usethevoice/package.json", "utf8"));
execFileSync("npm", ["pack", "--silent", "--workspace", "usethevoice", "--pack-destination", "apps/web/dist"], {
  cwd: "../..",
  stdio: "inherit",
});
copyFileSync(`dist/usethevoice-${version}.tgz`, "dist/i");
copyFileSync("../../packages/usethevoice/SKILL.md", "dist/skill.md");
// The page's words go into the HTML, for readers and crawlers that don't run scripts.
const { end, page, scene, side } = await import("./.prerender/prerender.js");
const html = readFileSync("dist/index.html", "utf8");
writeFileSync(
  "dist/index.html",
  html.replace('<div id="root"></div>', () => `<div id="root">${page()}</div>`),
);
writeFileSync(
  "dist/docs.html",
  readFileSync("dist/docs.html", "utf8")
    .replace('<div id="scene"></div>', () => `<div id="scene">${scene()}</div>`)
    .replace('<footer id="end"></footer>', () => `<footer id="end">${end()}</footer>`)
    .replace('<div id="side"></div>', () => `<div id="side">${side(contents)}</div>`),
);
rmSync(".prerender", { recursive: true });

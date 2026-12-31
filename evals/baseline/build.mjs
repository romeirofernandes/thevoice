// node evals/baseline/build.mjs <folder with commit 6cf1825 checked out>
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
const here = path.dirname(fileURLToPath(import.meta.url)),
  old = path.resolve(process.argv[2]);
const alias = {
  "@thevoice/core": `${old}/packages/core/src/index.ts`,
  "@thevoice/react/host": `${old}/packages/react/src/host.ts`,
  "@thevoice/react/client": `${old}/packages/react/src/client.ts`,
  "@thevoice/server/production": `${old}/packages/server/src/production.ts`,
  "@thevoice/server": `${old}/packages/server/src/index.ts`,
};
const shared = {
  bundle: true,
  alias,
  logLevel: "error",
  nodePaths: [path.join(old, "node_modules"), path.join(here, "../../node_modules")],
  tsconfigRaw: {},
};
await build({ ...shared, entryPoints: [`${here}/client.ts`], format: "iife", outfile: `${old}/old-client.js` });
await build({
  ...shared,
  entryPoints: [`${here}/server.ts`],
  format: "esm",
  platform: "node",
  outfile: `${old}/old-server.mjs`,
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});
await build({
  ...shared,
  entryPoints: [`${old}/packages/cli/src/index.ts`],
  format: "esm",
  platform: "node",
  packages: "external",
  outfile: `${old}/old-cli.mjs`,
});

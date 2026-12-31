import { defineConfig } from "tsup";
export default defineConfig([
  {
    entry: { index: "src/index.ts" },
    format: "esm",
    dts: true,
    clean: true,
    external: ["react", "react-dom"],
    banner: { js: '"use client";' },
  },
  {
    entry: {
      server: "src/server/index.ts",
      node: "src/server/node.ts",
      vite: "src/cli/vite.ts",
      cli: "src/cli/index.ts",
    },
    format: "esm",
    dts: { entry: { server: "src/server/index.ts", node: "src/server/node.ts", vite: "src/cli/vite.ts" } },
    platform: "node",
    external: ["playwright", "playwright-core", "typescript", "vite"],
  },
]);

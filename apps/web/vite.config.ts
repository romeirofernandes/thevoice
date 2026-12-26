import { fileURLToPath } from "node:url";
import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import voice from "usethevoice/vite";
import { defineConfig } from "vite";
// @ts-expect-error It is plain JavaScript, because pack.mjs runs it too.
import { docs } from "./docs.mjs";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig(({ isSsrBuild }) => ({
  // The site draws its own interface, so it takes the engine without the widget.
  plugins: [voice({ widget: false }), react(), tailwind(), docs()],
  resolve: { alias: { "@": here("src/beui") } },
  worker: { format: "es" },
  build: isSsrBuild ? {} : { rollupOptions: { input: [here("index.html"), here("docs.html")] } },
  server: { port: 5180 },
}));

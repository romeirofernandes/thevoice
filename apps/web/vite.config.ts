import { defineConfig, loadEnv, type Plugin } from "vite";
import {
  agentGuide,
  llmsIndex,
  renderSeoHtml,
  robots,
  sitemap,
  siteOrigin,
} from "./seo";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
function seoPlugin(configured?: string): Plugin {
  const origin = siteOrigin(configured);
  return {
    name: "the-voice-seo",
    enforce: "post",
    transformIndexHtml(html, context) {
      return renderSeoHtml(
        html,
        ["/docs"].includes(context.path) ? context.path : "/",
        origin,
      );
    },
    generateBundle(_, bundle) {
      const index = bundle["index.html"];
      if (index?.type !== "asset") return;
      for (const path of ["/docs", "/dashboard"])
        this.emitFile({
          type: "asset",
          fileName: `${path.slice(1)}/index.html`,
          source: renderSeoHtml(String(index.source), path, origin),
        });
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: robots(origin),
      });
      if (origin)
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: sitemap(origin),
        });
      this.emitFile({
        type: "asset",
        fileName: "llms.txt",
        source: llmsIndex(origin),
      });
      this.emitFile({
        type: "asset",
        fileName: "llms-full.txt",
        source: agentGuide,
      });
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split("?")[0];
        if (path === "/playground" || path === "/playground/") {
          response.writeHead(302, { Location: "/" });
          response.end();
          return;
        }
        const base = origin ?? `http://${request.headers.host}`;
        const body =
          path === "/llms-full.txt"
            ? agentGuide
            : path === "/llms.txt"
              ? llmsIndex(base)
              : path === "/robots.txt"
                ? robots(base)
                : path === "/sitemap.xml"
                  ? sitemap(base)
                  : undefined;
        if (body === undefined) return next();
        response.setHeader(
          "Content-Type",
          path === "/sitemap.xml"
            ? "application/xml; charset=utf-8"
            : "text/plain; charset=utf-8",
        );
        response.end(body);
      });
    },
  };
}
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    root: fileURLToPath(new URL(".", import.meta.url)),
    plugins: [
      react(),
      tailwindcss(),
      seoPlugin(process.env.SITE_URL || env.SITE_URL),
    ],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
        "@thevoice/core": fileURLToPath(
          new URL("../../packages/core/src/index.ts", import.meta.url),
        ),
        "@thevoice/react/styles.css": fileURLToPath(
          new URL("../../packages/react/src/styles.css", import.meta.url),
        ),
        "@thevoice/react": fileURLToPath(
          new URL("../../packages/react/src/index.tsx", import.meta.url),
        ),
      },
    },
    server: {
      host: "127.0.0.1",
      port: Number(process.env.WEB_PORT || 5173),
      proxy: { "/api": `http://127.0.0.1:${process.env.PORT || 8787}` },
    },
    build: { outDir: "dist", chunkSizeWarningLimit: 700 },
  };
});

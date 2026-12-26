import react from "@vitejs/plugin-react";
import voice from "usethevoice/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // The site draws its own interface, so it takes the engine without the widget.
  plugins: [voice({ widget: false }), react()],
  server: { port: 5180 },
});

import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  use: { baseURL: "http://localhost:5181" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "phone", use: devices["iPhone 15"] },
  ],
  webServer: {
    command: "npm run build && npx vite preview --port 5181 --strictPort",
    cwd: "apps/web",
    url: "http://localhost:5181",
    reuseExistingServer: false,
  },
});

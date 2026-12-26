import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["packages/usethevoice/tests/**/*.test.{ts,tsx}"] } });

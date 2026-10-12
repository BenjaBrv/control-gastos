import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 240000,
  expect: { timeout: 20000 },
  use: {
    baseURL: process.env.APP_URL || "http://127.0.0.1:3001",
    viewport: { width: 390, height: 844 },
    launchOptions: {
      executablePath: (process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined)),
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    },
  },
  reporter: "list",
});

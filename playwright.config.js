import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config({ path: ".env.development", quiet: true });

const BASE_URL = "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.js",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    locale: "pt-BR",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      // O cardápio é usado quase sempre pelo celular.
      name: "celular",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command: "npm run services:up && next dev",
    url: `${BASE_URL}/api/v1/status`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { ORDERING_ENABLED: "true" },
  },
});

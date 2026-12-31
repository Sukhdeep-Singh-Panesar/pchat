import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const webOrigin = "http://localhost:3200";
const apiOrigin = "http://localhost:3201";

export default defineConfig({
  testDir: "./e2e",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: webOrigin,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
  webServer: [
    {
      command: "npm run test:db:migrate && npm run build && npm run test:serve",
      cwd: path.resolve("../api"),
      url: `${apiOrigin}/health`,
      env: { PCHAT_E2E: "1", NODE_ENV: "test" },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npm run build && npm run start -- --port 3200",
      cwd: path.resolve("."),
      env: { PCHAT_E2E: "1", NEXT_PUBLIC_API_URL: apiOrigin, AUTH_API_URL: apiOrigin },
      url: webOrigin,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});

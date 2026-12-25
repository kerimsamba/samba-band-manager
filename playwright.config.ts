import { existsSync } from "node:fs";
import { chromium, defineConfig, devices } from "@playwright/test";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const url = "http://127.0.0.1:5174";

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  // Every page draws a 3D street, so a few at a time.
  workers: 3,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: url,
    trace: "off",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: existsSync(chromium.executablePath()) ? undefined : CHROME,
      args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
    {
      name: "mobile",
      grep: /mobile:/,
      use: { ...devices["iPhone 13"], browserName: "chromium", viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 5174 --strictPort",
    url,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});

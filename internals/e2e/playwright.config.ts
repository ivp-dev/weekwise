import { defineConfig, devices } from "@playwright/test";

/** The React stories in Ladle, and the demo page of @weekwise/dom; other ports beside servers of yours. */
const REACT_PORT = Number(process.env.E2E_REACT_PORT ?? 61000);
const DOM_PORT = Number(process.env.E2E_DOM_PORT ?? 61100);
const REACT = `http://localhost:${REACT_PORT}`;
const DOM = `http://localhost:${DOM_PORT}`;

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // the runners of GitHub have 4 cores: one is left to the servers of the pages
  workers: process.env.CI ? 3 : undefined,
  // the list has the time of each test in the log of CI
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "html",
  use: { trace: "on-first-retry" },
  projects: [
    { name: "react-chromium", testDir: "./src/react", use: { ...devices["Desktop Chrome"], baseURL: REACT } },
    // Safari's engine: dragging behaved differently there (auto-scroll, text selection)
    { name: "react-webkit", testDir: "./src/react", use: { ...devices["Desktop Safari"], baseURL: REACT } },
    { name: "dom-chromium", testDir: "./src/dom", use: { ...devices["Desktop Chrome"], baseURL: DOM } },
  ],
  webServer: [
    {
      command: `pnpm --filter @weekwise/react-stories ladle:serve --port ${REACT_PORT}`,
      url: REACT,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `pnpm --filter @weekwise/dom-demo dev --port ${DOM_PORT} --strictPort`,
      url: DOM,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});

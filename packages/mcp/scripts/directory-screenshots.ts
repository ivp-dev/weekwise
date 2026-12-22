/**
 * Takes the screenshots for the Claude and ChatGPT app directories into a folder: the
 * calendar alone, cropped to the app, at least 1000 px wide. Run it after a change to how the
 * view looks:
 *
 *   pnpm --filter @weekwise/mcp screenshot:directory <folder>
 *
 * It starts the dev host itself and stops it when done. The listing material lives outside the
 * repository; a relative folder is read from where the command was run.
 */
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "@playwright/test";

const PORT = 61213;
const HOST_URL = `http://localhost:${PORT}/`;
const folder = process.argv[2];
if (!folder) {
  process.stderr.write("Usage: pnpm --filter @weekwise/mcp screenshot:directory <folder>\n");
  process.exit(1);
}
const OUTPUT = resolve(process.env.INIT_CWD ?? process.cwd(), folder) + "/";

interface Shot {
  file: string;
  query: string;
  /** What to do in the view before the screenshot. */
  prepare?: (page: Page) => Promise<void>;
}

const shots: Shot[] = [
  { file: "1-week.png", query: "" },
  { file: "2-week-dark.png", query: "?theme=dark" },
  {
    file: "3-month.png",
    query: "",
    prepare: async (page) => {
      const view = page.frameLocator("iframe");
      await view.getByRole("button", { name: "Month" }).click();
    },
  },
];

/** Resolves once the dev host answers, or rejects after `timeout` milliseconds. */
async function waitForHost(timeout: number) {
  const deadline = Date.now() + timeout;
  // one try after another, until the host answers
  while (Date.now() < deadline) {
    try {
      // oxlint-disable-next-line no-await-in-loop
      const response = await fetch(HOST_URL);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    // oxlint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The dev host did not start on ${HOST_URL}`);
}

// its own process group, so that stopping it stops vite too
const host = spawn("pnpm", ["dev:host", "--port", String(PORT), "--strictPort"], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  detached: true,
  stdio: "ignore",
});
const stopHost = () => {
  if (host.pid !== undefined) process.kill(-host.pid, "SIGTERM");
};

try {
  await waitForHost(120_000);
  const browser = await chromium.launch();
  try {
    for (const shot of shots) {
      // one page per shot; at 2x the ~850 px chat column gives a screenshot ~1700 px wide
      // oxlint-disable-next-line no-await-in-loop
      const page = await browser.newPage({
        viewport: { width: 900, height: 1400 },
        deviceScaleFactor: 2,
        timezoneId: "Europe/Berlin",
        colorScheme: shot.query.includes("dark") ? "dark" : "light",
      });
      // the same "now" in every run: Monday 7 December, 10:40 in Berlin
      // oxlint-disable-next-line no-await-in-loop
      await page.clock.setFixedTime(new Date("2026-12-07T09:40:00Z"));
      // oxlint-disable-next-line no-await-in-loop
      await page.goto(HOST_URL + shot.query);
      // oxlint-disable-next-line no-await-in-loop
      await page.frameLocator("iframe").locator(".ww-event").first().waitFor();
      // oxlint-disable-next-line no-await-in-loop
      await shot.prepare?.(page);
      // the iframe takes its final height after the view settles
      // oxlint-disable-next-line no-await-in-loop
      await page.waitForTimeout(800);
      // oxlint-disable-next-line no-await-in-loop
      await page.locator("iframe").screenshot({ path: OUTPUT + shot.file });
      process.stdout.write(`Saved ${OUTPUT}${shot.file}\n`);
      // oxlint-disable-next-line no-await-in-loop
      await page.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  stopHost();
}

/**
 * Takes the screenshots of the chat calendar for the docs site, light and dark
 * (apps/docs/src/assets/mcp-calendar.png, mcp-calendar-dark.png): the dev host's chat, with the
 * first proposed time confirmed and sent as the user's message. Run it after a change to how the view looks:
 *
 *   pnpm --filter @weekwise/mcp screenshot:docs
 *
 * It starts the dev host itself and stops it when done.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const PORT = 61212;
const HOST_URL = `http://localhost:${PORT}/`;
const ASSETS = new URL("../../../apps/docs/src/assets/", import.meta.url);
const shots = [
  { theme: "light", file: "mcp-calendar.png" },
  { theme: "dark", file: "mcp-calendar-dark.png" },
] as const;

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
    for (const { theme, file } of shots) {
      // 852px of chat at 2x, as on the docs page; the view shows Berlin time wherever it runs
      // oxlint-disable-next-line no-await-in-loop
      const page = await browser.newPage({
        viewport: { width: 900, height: 1400 },
        deviceScaleFactor: 2,
        timezoneId: "America/New_York",
        colorScheme: theme,
      });
      // "now" the Friday before the week shown: no today mark or now line in it
      // oxlint-disable-next-line no-await-in-loop
      await page.clock.setFixedTime(new Date("2026-12-04T09:00:00Z"));
      // oxlint-disable-next-line no-await-in-loop
      await page.goto(`${HOST_URL}?theme=${theme}`);
      const view = page.frameLocator("iframe");
      // oxlint-disable-next-line no-await-in-loop
      await view.getByRole("heading", { name: "Design review with Anna" }).waitFor();
      // oxlint-disable-next-line no-await-in-loop
      await view.locator(".ww-event.wwa-selected").waitFor();
      // oxlint-disable-next-line no-await-in-loop
      await view.getByRole("button", { name: "Confirm" }).click();
      // oxlint-disable-next-line no-await-in-loop
      await page.locator(".bubble--user").waitFor();
      // the iframe takes its final height after the choice
      // oxlint-disable-next-line no-await-in-loop
      await page.waitForTimeout(800);
      const output = fileURLToPath(new URL(file, ASSETS));
      // oxlint-disable-next-line no-await-in-loop
      await page.locator(".chat").screenshot({ path: output });
      process.stdout.write(`Saved ${output}\n`);
      // oxlint-disable-next-line no-await-in-loop
      await page.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  stopHost();
}

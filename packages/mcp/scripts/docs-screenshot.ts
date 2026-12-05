/**
 * Takes the screenshot of the chat calendar for the docs site
 * (apps/docs/src/assets/mcp-calendar.png): the dev host's chat, with the first proposed time
 * confirmed and sent as the user's message. Run it after a change to how the view looks:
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
const OUTPUT = fileURLToPath(new URL("../../../apps/docs/src/assets/mcp-calendar.png", import.meta.url));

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
    // 852px of chat at 2x, as on the docs page; the view shows Berlin time wherever it runs
    const page = await browser.newPage({
      viewport: { width: 900, height: 1400 },
      deviceScaleFactor: 2,
      timezoneId: "America/New_York",
    });
    await page.goto(HOST_URL);
    const view = page.frameLocator("iframe");
    await view.getByRole("heading", { name: "Design review with Anna" }).waitFor();
    await view.locator(".ww-event.wwa-selected").waitFor();
    await view.getByRole("button", { name: "Confirm" }).click();
    await page.locator(".bubble--user").waitFor();
    // the iframe takes its final height after the choice
    await page.waitForTimeout(800);
    await page.locator(".chat").screenshot({ path: OUTPUT });
    process.stdout.write(`Saved ${OUTPUT}\n`);
  } finally {
    await browser.close();
  }
} finally {
  stopHost();
}

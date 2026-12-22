import { expect, test } from "@playwright/test";

import { testResources } from "../shared/resources";

testResources({
  open: async (page) => {
    await page.goto("/?resources&view=day");
  },
  ghosts: ".ww-event--ghost",
});

test("reports everything a moved event belongs to", async ({ page }) => {
  await page.goto("/?resources&view=day");
  await page.locator('[data-key="r2"][data-resource="anna"]').focus();
  await page.keyboard.press("Alt+ArrowRight");
  const log = () =>
    page.evaluate(() => (window as unknown as { __weekwiseLog: { type: string }[] }).__weekwiseLog.at(-1));
  await expect.poll(log).toMatchObject({ type: "change", id: "r2", resources: ["vera", "boris", "room"] });
});

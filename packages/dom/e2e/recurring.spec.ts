import { expect, test, type Page } from "@playwright/test";

type LogEntry = { type: string; id?: string; start?: string; occurrence?: number };

const log = (page: Page) => page.evaluate(() => (window as unknown as { __weekwiseLog: LogEntry[] }).__weekwiseLog);

/** The first entry of a type in the log: the test fails without one. */
async function first(page: Page, type: LogEntry["type"]) {
  const entry = (await log(page)).find((e) => e.type === type);
  if (!entry) throw new Error(`No ${type} in the log`);
  return entry;
}

/** Gym, every day at 07:00 from three days ago, but tomorrow. Returns today's column. */
async function openRecurring(page: Page) {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/?recurring");
  await expect(page.locator(".ww-dayweek__drawer .ww-event").first()).toBeAttached();
  return Number(await page.locator(".ww-dayweek__drawer[data-today]").getAttribute("data-index"));
}

/** Whether Gym is on the day `index`: from three days before today, but tomorrow. */
const hasGym = (today: number, index: number) => index >= today - 3 && index !== today + 1;

const gymIn = (page: Page, index: number) =>
  page.locator(`.ww-dayweek__drawer[data-index="${index}"] .ww-event`, { hasText: "Gym" });

test("shows a daily event on every day of the week from its start but the excluded one", async ({ page }) => {
  const today = await openRecurring(page);
  for (let index = 0; index < 7; index++) {
    await expect(gymIn(page, index)).toHaveCount(hasGym(today, index) ? 1 : 0);
  }
});

test("deletes one occurrence from the keyboard, and tells which", async ({ page }) => {
  const today = await openRecurring(page);
  const gym = gymIn(page, today);
  await gym.focus();
  await page.keyboard.press("Delete");

  await expect(gymIn(page, today)).toHaveCount(0);
  const deleted = await first(page, "delete");
  // today is the fourth: the series started three days ago
  expect(deleted).toMatchObject({ id: "7", occurrence: 3 });
  for (let index = 0; index < 7; index++) {
    if (index !== today) await expect(gymIn(page, index)).toHaveCount(hasGym(today, index) ? 1 : 0);
  }
});

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/**
 * The Recurring story: the week of 13 May 2024 with recurring events; Gym is every day at 07:00
 * but Wednesday. `scope` is what a change to one occurrence changes.
 */
async function openRecurring(page: Page, scope: "this event" | "this and following events" | "all events") {
  // tall enough for the timeline down to the morning without scrolling the page
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/?story=calendar--recurring");
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();
  await page.getByLabel("Change", { exact: true }).selectOption({ label: scope });
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

/** The card of `title` on the day `index` (0 is Monday). */
const card = (page: Page, index: number, title: string) =>
  page.locator(`[data-day-index='${index}'] [data-drag-source]`, { hasText: title });

/** Drags the card of `title` on the day `index` one hour later. */
async function dragHourLater(page: Page, index: number, title: string) {
  const hour =
    (await boxOf(page.getByText("08:00", { exact: true }))).y -
    (await boxOf(page.getByText("07:00", { exact: true }))).y;
  const box = await boxOf(card(page, index, title));
  const x = box.x + box.width / 2;
  const y = box.y + 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 3, { steps: 3 });
  await page.mouse.move(x, y + hour, { steps: 12 });
  await page.mouse.up();
}

const GYM_DAYS = [0, 1, 3, 4, 5, 6];

test("shows each occurrence on its day, at its own time, but the excluded one", async ({ page }) => {
  await openRecurring(page, "this event");
  for (const day of GYM_DAYS) await expect(card(page, day, "Gym")).toContainText("07:00 – 08:00");
  await expect(card(page, 2, "Gym")).toHaveCount(0);
  for (const day of [0, 1, 2, 3, 4]) await expect(card(page, day, "Standup")).toHaveCount(1);
  await expect(card(page, 5, "Standup")).toHaveCount(0);
  // every other week: 30 April, 14 May
  await expect(card(page, 1, "1:1 with Ana")).toHaveCount(1);
});

test("moves one occurrence alone out of its series", async ({ page }) => {
  await openRecurring(page, "this event");
  await dragHourLater(page, 1, "Gym");

  await expect(card(page, 1, "Gym")).toContainText("08:00 – 09:00");
  // an event of its own now: no mark of a series
  await expect(card(page, 1, "Gym").getByLabel("Repeats")).toHaveCount(0);
  for (const day of [0, 3, 4, 5, 6]) await expect(card(page, day, "Gym")).toContainText("07:00 – 08:00");
});

test("moves an occurrence and the following ones", async ({ page }) => {
  await openRecurring(page, "this and following events");
  await dragHourLater(page, 3, "Gym");

  for (const day of [0, 1]) await expect(card(page, day, "Gym")).toContainText("07:00 – 08:00");
  for (const day of [3, 4, 5, 6]) await expect(card(page, day, "Gym")).toContainText("08:00 – 09:00");
});

test("moves the whole series", async ({ page }) => {
  await openRecurring(page, "all events");
  await dragHourLater(page, 4, "Gym");

  for (const day of GYM_DAYS) await expect(card(page, day, "Gym")).toContainText("08:00 – 09:00");
  await expect(card(page, 2, "Gym")).toHaveCount(0);
});

test("deletes one occurrence by its button", async ({ page }) => {
  await openRecurring(page, "this event");
  await card(page, 3, "Standup").getByRole("button", { name: "Delete Standup", exact: true }).click();

  await expect(card(page, 3, "Standup")).toHaveCount(0);
  for (const day of [0, 1, 2, 4]) await expect(card(page, day, "Standup")).toHaveCount(1);
});

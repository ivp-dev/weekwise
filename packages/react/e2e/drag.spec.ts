import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** The Scrollable story: a 600px calendar whose timeline scrolls, scrolled to the top. */
async function openScrollable(page: Page) {
  await page.goto("/?story=calendar--scrollable");
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();

  // the nearest of the event's root__body ancestors: the calendar's own body holds the view
  const timeline = page
    .locator("[data-drag-source]")
    .first()
    .locator("xpath=ancestor::div[contains(@class, 'root__body')]")
    .last();
  await timeline.evaluate((element) => (element.scrollTop = 0));
  return timeline;
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

/** Presses the middle of an event (away from its resize edges) and starts dragging it. */
async function grab(page: Page, event: Locator) {
  const box = await boxOf(event);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 2, y + 25, { steps: 5 });
  return { x: x + 2, y: y + 25 };
}

const cursorAt = (page: Page, x: number, y: number) =>
  page.evaluate(([x, y]) => {
    const element = document.elementFromPoint(x, y);
    return element ? getComputedStyle(element).cursor : null;
  }, [x, y] as const);

test("auto-scrolls the timeline while an event is held at its bottom edge", async ({ page }) => {
  const timeline = await openScrollable(page);
  const timelineBox = await boxOf(timeline);
  const event = page.locator("[data-drag-source]", { hasText: "Morning standup" });

  const { x } = await grab(page, event);
  await page.mouse.move(x, timelineBox.y + timelineBox.height - 5, { steps: 10 });

  await expect.poll(() => timeline.evaluate((element) => element.scrollTop)).toBeGreaterThan(100);
  await page.mouse.up();
});

test("shows the drag cursors: grab, grabbing, not allowed outside the calendar", async ({ page }) => {
  await openScrollable(page);
  const event = page.locator("[data-drag-source]", { hasText: "Morning standup" });
  const box = await boxOf(event);

  expect(await cursorAt(page, box.x + box.width / 2, box.y + box.height / 2)).toBe("grab");

  const point = await grab(page, event);
  expect(await cursorAt(page, point.x, point.y)).toBe("grabbing");

  await page.mouse.move(5, 5, { steps: 5 });
  expect(await cursorAt(page, 5, 5)).toBe("not-allowed");

  await page.mouse.up();
  await expect(page.locator("html")).not.toHaveClass(/ww-cursor-/);
});

test("does not select the event's text while it is dragged", async ({ page }) => {
  await openScrollable(page);
  const event = page.locator("[data-drag-source]", { hasText: "Morning standup" });
  const selection = () => page.evaluate(() => document.getSelection()?.toString() ?? "");
  const box = await boxOf(event);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  // within the threshold: not a drag yet, and no selection either
  await page.mouse.move(x + 3, y + 2);
  expect(await selection()).toBe("");

  await page.mouse.move(x + 60, y + 40, { steps: 10 });
  expect(await selection()).toBe("");

  await page.mouse.up();
  expect(await selection()).toBe("");
});

test("returns the event in place when it is released outside the calendar", async ({ page }) => {
  await openScrollable(page);
  const event = page.locator("[data-drag-source]", { hasText: "Morning standup" });
  const before = await boxOf(event);

  await grab(page, event);
  await page.mouse.move(5, 5, { steps: 5 });
  await page.mouse.up();

  // the overlay flies back onto the event, then goes
  await expect(page.locator("[class*='root_isReturning']")).toHaveCount(1);
  await expect(page.locator("[class*='root_isReturning']")).toHaveCount(0);
  expect(await boxOf(event)).toEqual(before);
});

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
  page.evaluate(
    ([x, y]) => {
      const element = document.elementFromPoint(x, y);
      return element ? getComputedStyle(element).cursor : null;
    },
    [x, y] as const
  );

test("auto-scrolls the timeline while an event is held at its bottom edge", async ({ page }) => {
  const timeline = await openScrollable(page);
  const timelineBox = await boxOf(timeline);
  const event = page.locator("[data-drag-source]", { hasText: "Morning standup" });

  const { x } = await grab(page, event);
  await page.mouse.move(x, timelineBox.y + timelineBox.height - 5, { steps: 10 });

  await expect.poll(() => timeline.evaluate((element) => element.scrollTop)).toBeGreaterThan(100);
  await page.mouse.up();
});

test("resizes an event to the time under the pointer while the timeline auto-scrolls", async ({ page }) => {
  const timeline = await openScrollable(page);
  const timelineBox = await boxOf(timeline);
  const event = page.locator("[data-drag-source]", { hasText: "Morning standup" });
  const box = await boxOf(event);
  const x = box.x + box.width / 2;

  // the bottom edge held at the bottom of the timeline: it scrolls under the still pointer
  await page.mouse.move(x, box.y + box.height - 2);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height + 20, { steps: 4 });
  const pointerY = timelineBox.y + timelineBox.height - 5;
  await page.mouse.move(x, pointerY, { steps: 10 });
  await expect.poll(() => timeline.evaluate((element) => element.scrollTop)).toBeGreaterThan(100);
  await page.mouse.up();

  // the edge follows the time under the pointer, not where it was before the scroll
  const hour = (await boxOf(page.locator("[data-day-index]").first())).height / 24;
  const after = await boxOf(event);
  expect(Math.abs(after.y + after.height - pointerY)).toBeLessThan(hour / 2);
});

test("resizes an event by its top edge, not moving it", async ({ page }) => {
  await page.goto("/?story=calendar--week");
  const event = page.locator("[data-drag-source]", { hasText: "Lunch" });
  const box = await boxOf(event);
  const hour = (await boxOf(page.locator("[data-day-index]").first())).height / 24;
  const x = box.x + box.width / 2;

  // the top edge an hour up: the event starts an hour earlier and still ends where it did
  await page.mouse.move(x, box.y + 2);
  await page.mouse.down();
  await page.mouse.move(x, box.y + 2 - hour, { steps: 8 });
  await page.mouse.up();

  await expect.poll(async () => Math.round((await boxOf(event)).height / hour)).toBe(2);
  const after = await boxOf(event);
  expect(Math.abs(after.y + after.height - (box.y + box.height))).toBeLessThan(2);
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

for (const [layout, width] of [
  ["compact", 1280],
  ["narrow", 800],
] as const) {
  test(`moves a 15-minute event of the ${layout} grid by its middle`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?story=calendar--empty-week");
    await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();

    const day = page.locator("[data-day-index='2']");
    await day.scrollIntoViewIfNeeded();
    const viewport = await boxOf(day.locator("xpath=.."));
    const box = await boxOf(day);
    const hour = viewport.height / 24;
    const x = box.x + box.width / 2;
    const y = Math.max(viewport.y + 10 * hour, box.y + hour);

    // draw a quarter of an hour, the shortest event of the default time step
    await page.mouse.move(x, y + 1);
    await page.mouse.down();
    await page.mouse.move(x, y + hour / 4 - 1, { steps: 5 });
    await page.mouse.up();

    const created = page.locator("[data-drag-source]", { hasText: "New event" });
    await expect(created).toHaveCount(1);
    const event = await boxOf(created);
    expect(Math.round((event.height / hour) * 60)).toBe(15);

    // its title and the story's delete button show: the card drops its padding and centres them
    // (their line boxes may be taller than the event, the glyphs in their middle fit)
    for (const part of [created.getByText("New event"), created.getByRole("button", { name: /^Delete/ })]) {
      const box = await boxOf(part);
      expect(Math.abs(box.y + box.height / 2 - (event.y + event.height / 2))).toBeLessThanOrEqual(1);
    }

    // its middle is for dragging, not taken by the resize edges (left of the story's delete button)
    const middle = { x: event.x + event.width / 4, y: event.y + event.height / 2 };
    expect(await cursorAt(page, middle.x, middle.y)).toBe("grab");

    const nextDay = await boxOf(page.locator("[data-day-index='3']"));
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x + 10, middle.y, { steps: 3 });
    await page.mouse.move(nextDay.x + nextDay.width / 2, middle.y, { steps: 10 });
    await page.mouse.up();

    await expect(page.locator("[data-day-index='3'] [data-drag-source]", { hasText: "New event" })).toHaveCount(1);
    const moved = await boxOf(page.locator("[data-day-index='3'] [data-drag-source]", { hasText: "New event" }));
    expect(Math.round((moved.height / hour) * 60)).toBe(15);
  });
}

test("drops a month event on a day where the pointer is over another event's button", async ({ page }) => {
  await page.goto("/?story=calendar--month");
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();

  const column = (event: Locator) => event.evaluate((el) => getComputedStyle(el).getPropertyValue("--ww-column"));
  const standup = page.locator("[data-drag-source]", { hasText: "Morning standup" });
  const review = page.locator("[data-drag-source]", { hasText: "Design review" });
  const reviewDay = await column(review);
  // the other event's delete button, in a bar drawn over its day, not in the day itself
  const button = await boxOf(review.getByRole("button", { name: /^Delete/ }));
  const to = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
  const from = await boxOf(standup);

  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + from.height / 2, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 10 });

  expect(await cursorAt(page, to.x, to.y)).toBe("grabbing");
  await page.mouse.up();

  await expect.poll(() => column(standup)).toBe(reviewDay);
});

test("draws a dragged event under the pointer, blocked, over days it cannot go to", async ({ page }) => {
  // May 2024 is in the past, and a time frame keeps edits out of the past: no day takes the event.
  // Tall enough for the whole day: the timeline does not scroll under the pointer.
  await page.setViewportSize({ width: 1280, height: 1800 });
  await page.goto("/?story=calendar--working-hours");
  const event = page.locator("[data-drag-source]", { hasText: "Morning standup" });
  const before = await boxOf(event);
  const columns = page.locator("[data-day-index]");
  const first = await boxOf(columns.nth(0));
  const second = await boxOf(columns.nth(1));
  const hour = first.height / 24;
  // the drag overlay: placed in pixels, unlike the events of the timeline
  const overlay = page.locator('div[class*="root_isDragging"][style*="px"]');

  const x = before.x + before.width / 2;
  const grabbedAt = before.y + 10;
  await page.mouse.move(x, grabbedAt);
  await page.mouse.down();
  // on its own day, three hours later
  await page.mouse.move(x, grabbedAt + 3 * hour, { steps: 10 });
  await expect(overlay).toHaveClass(/root_isBlocked/);
  let box = await boxOf(overlay);
  expect(Math.abs(box.y - (before.y + 3 * hour))).toBeLessThan(hour / 2);

  // the next day, the same time: it moves along with the pointer
  await page.mouse.move(x + second.x - first.x, grabbedAt + 3 * hour, { steps: 10 });
  box = await boxOf(overlay);
  expect(Math.abs(box.x - second.x)).toBeLessThan(5);
  expect(Math.abs(box.y - (before.y + 3 * hour))).toBeLessThan(hour / 2);
  await expect(overlay).toHaveClass(/root_isBlocked/);

  // past the end of the time frame, at 21:00: still under the pointer, not held at its end
  const at21 = first.y + 21 * hour;
  await page.mouse.move(x + second.x - first.x, at21 + 10, { steps: 10 });
  box = await boxOf(overlay);
  expect(Math.abs(box.y - at21)).toBeLessThan(hour / 2);

  await page.mouse.up();
  // nothing moved
  await expect.poll(async () => (await boxOf(event)).y).toBeCloseTo(before.y, 0);
});

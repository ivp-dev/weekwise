import { expect, test, type Page } from "@playwright/test";

type LogEntry = { type: string; id?: string; start?: string; end?: string; view?: string };

const log = (page: Page) => page.evaluate(() => (window as unknown as { __weekwiseLog: LogEntry[] }).__weekwiseLog);

/** The first entry of a type in the log: the test fails without one. */
async function first(page: Page, type: LogEntry["type"]) {
  const entry = (await log(page)).find((e) => e.type === type);
  if (!entry) throw new Error(`No ${type} in the log`);
  return entry;
}
const localTime = (iso: string) => {
  const date = new Date(iso);
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
};

/** Scrolls the timeline so that `hour` is near the top and returns the viewport box. */
async function timeline(page: Page, hour: number) {
  await page.locator(".ww-dayweek__body").evaluate((el, h) => (el.scrollTop = h * 60 - 60), hour);
  return (await page.locator(".ww-dayweek__viewport").boundingBox())!;
}

test("renders the week view with toolbar controls and events", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Previous", "Next", "Today"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  for (const name of ["Day", "Week", "Month"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(page.locator(".ww-dayweek__day-header")).toHaveCount(7);
  await expect(page.locator(".ww-event", { hasText: "Standup" })).toBeVisible();
});

test("switches between day, week and month views", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.locator(".ww-dayweek__day-header")).toHaveCount(1);
  await page.getByRole("button", { name: "Month" }).click();
  await expect(page.locator(".ww-month__day")).toHaveCount(42);
  await expect(page.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
  expect((await log(page)).filter((e) => e.type === "view").map((e) => e.view)).toEqual(["day", "month"]);
});

test("navigates with the toolbar and the date picker", async ({ page }) => {
  await page.goto("/?view=month");
  const toggle = page.getByRole("button", { name: /^Choose date/ });
  const before = await toggle.textContent();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(toggle).not.toHaveText(before!);

  await toggle.click();
  const dialog = page.getByRole("dialog", { name: "Choose date" });
  await expect(dialog).toBeVisible();
  // the month view's picker shows the months: back by one from the keyboard
  await dialog.locator('.ww-popover__cell[tabindex="0"]').press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(toggle).toHaveText(before!);
});

test("creates an event by dragging on the timeline", async ({ page }) => {
  await page.goto("/?view=day");
  const box = await timeline(page, 13);
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 13 * 60 + 5);
  await page.mouse.down();
  await page.mouse.move(x, box.y + 13 * 60 + 30, { steps: 5 });
  await expect(page.locator(".ww-pointer-preview")).toBeVisible();
  await page.mouse.move(x, box.y + 14 * 60 - 5, { steps: 5 });
  await page.mouse.up();

  const created = await first(page, "create");
  expect([localTime(created.start!), localTime(created.end!)]).toEqual(["13:00", "14:00"]);
  await expect(page.locator(".ww-event", { hasText: "New event" })).toBeVisible();
});

test("moves an event to a later time", async ({ page }) => {
  await page.goto("/?view=day");
  await timeline(page, 9);
  const event = page.locator(".ww-event", { hasText: "Standup" });
  const box = (await event.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 30, { steps: 5 });
  await page.mouse.move(x, y + 60, { steps: 5 });
  await page.mouse.up();

  const change = await first(page, "change");
  expect([localTime(change.start!), localTime(change.end!)]).toEqual(["10:00", "10:30"]);
});

test("resizes an event from its bottom edge", async ({ page }) => {
  await page.goto("/?view=day");
  await timeline(page, 9);
  const handle = page.locator(".ww-event", { hasText: "Standup" }).locator(".ww-event__resize--bottom");
  await page.locator(".ww-event", { hasText: "Standup" }).hover();
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 30, { steps: 6 });
  await page.mouse.up();

  const change = await first(page, "change");
  expect([localTime(change.start!), localTime(change.end!)]).toEqual(["9:00", "10:00"]);
});

test("resizes an event into a later day and moves it with all its days", async ({ page }) => {
  // Wednesday 15 May 2024: "Focus time" is on Tuesday, 14:00–16:00
  await page.clock.setFixedTime(new Date(2024, 4, 15, 8));
  await page.goto("/");
  const viewport = await timeline(page, 14);
  const parts = page.locator(".ww-event:not(.ww-event--ghost)", { hasText: "Focus time" });
  await parts.hover();
  const box = (await parts.locator(".ww-event__resize--bottom").boundingBox())!;
  const thursday = (await page.locator(".ww-dayweek__drawer").nth(3).boundingBox())!;

  // bottom edge from Tuesday into Thursday 15:00
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 30, { steps: 4 });
  await page.mouse.move(thursday.x + 40, viewport.y + 15 * 60, { steps: 10 });
  // while resizing, the event shows in every day it reaches
  await expect(page.locator(".ww-event--ghost")).toHaveCount(3);
  await page.mouse.up();

  let change = await first(page, "change");
  expect(new Date(change.start!)).toEqual(new Date(2024, 4, 14, 14));
  expect(new Date(change.end!)).toEqual(new Date(2024, 4, 16, 15));
  await expect(parts).toHaveCount(3);
  await expect(parts.nth(0)).toHaveClass(/ww-event--continued-after/);
  await expect(parts.nth(1)).toHaveClass(/ww-event--continued-before/);

  // dragged by its Wednesday part one day right, it keeps its length
  const wednesday = (await parts.nth(1).boundingBox())!;
  const y = viewport.y + 16 * 60;
  await page.mouse.move(wednesday.x + 20, y);
  await page.mouse.down();
  await page.mouse.move(wednesday.x + 30, y + 5, { steps: 4 });
  await page.mouse.move(thursday.x + 20, y, { steps: 10 });
  await page.mouse.up();

  [, change] = (await log(page)).filter((e) => e.type === "change");
  expect(new Date(change.start!)).toEqual(new Date(2024, 4, 15, 14));
  expect(new Date(change.end!)).toEqual(new Date(2024, 4, 17, 15));
});

test("moves an event to another day in the month view", async ({ page }) => {
  await page.goto("/?view=month");
  const source = page.locator(".ww-month__event", { hasText: "Standup" });
  const todayIndex = Number(await page.locator(".ww-month__day[data-today]").getAttribute("data-index"));
  const target = page.locator(`.ww-month__day[data-index="${todayIndex + 1}"]`);
  // below the day's event bars, which lie over the middle of the cell
  const box = await target.boundingBox();
  if (!box) throw new Error("No layout");
  await source.dragTo(target, { targetPosition: { x: box.width / 2, y: box.height - 6 } });

  const change = await first(page, "change");
  const start = new Date(change.start!);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  expect(start.toDateString()).toBe(tomorrow.toDateString());
  expect(localTime(change.start!)).toBe("9:00");
});

test("stretches an event into later days by the right edge of its bar in the month view", async ({ page }) => {
  await page.goto("/?view=month");
  const bar = page.locator(".ww-month__event", { hasText: "Standup" });
  const handle = bar.locator(".ww-month__resize--end");
  const todayIndex = Number(await page.locator(".ww-month__day[data-today]").getAttribute("data-index"));
  const target = page.locator(`.ww-month__day[data-index="${todayIndex + 2}"]`);

  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("No layout");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // into the target cell, which is in a later week when today is near the end of one
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await expect(page.locator(".ww-month__event--resizing")).not.toHaveCount(0);
  await page.mouse.up();

  const change = await first(page, "change");
  const inTwoDays = new Date();
  inTwoDays.setDate(inTwoDays.getDate() + 2);
  if (!change.start || !change.end) throw new Error("No change logged");
  expect(new Date(change.start).toDateString()).toBe(new Date().toDateString());
  expect(new Date(change.end).toDateString()).toBe(inTwoDays.toDateString());
  expect(localTime(change.end)).toBe("9:30");
});

test("edits and deletes events from the keyboard", async ({ page }) => {
  await page.goto("/?view=day");
  const event = page.locator(".ww-event", { hasText: "Standup" });
  await event.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Delete");
  expect((await log(page)).map((e) => e.type)).toEqual(["edit", "delete"]);
  await expect(event).toHaveCount(0);
});

test("shows the year and opens a clicked day in the day view", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?year&view=year");
  await expect(page.locator(".ww-year__month")).toHaveCount(12);
  // four months a row on a wide screen
  const tops = await page
    .locator(".ww-year__month")
    .evaluateAll((months) => months.slice(0, 5).map((month) => Math.round(month.getBoundingClientRect().top)));
  expect(new Set(tops.slice(0, 4)).size).toBe(1);
  expect(tops[4]).toBeGreaterThan(tops[0]);
  // the demo's events are around today
  await expect(page.locator(".ww-year__day[data-today] .ww-year__dot")).toHaveCount(1);

  const today = page.locator(".ww-year__day[data-today]");
  await today.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Day", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ww-event", { hasText: "Design review" })).toBeVisible();
});

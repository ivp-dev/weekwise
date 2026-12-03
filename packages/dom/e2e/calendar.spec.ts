import { expect, test, type Page } from "@playwright/test";

type LogEntry = { type: string; id?: string; start?: string; end?: string; view?: string };

const log = (page: Page) => page.evaluate(() => (window as unknown as { __weekwiseLog: LogEntry[] }).__weekwiseLog);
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
    await expect(page.getByRole("tab", { name, exact: true })).toBeVisible();
  }
  await expect(page.locator(".ww-dayweek__day-header")).toHaveCount(7);
  await expect(page.locator(".ww-event", { hasText: "Standup" })).toBeVisible();
});

test("switches between day, week and month views", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Day" }).click();
  await expect(page.locator(".ww-dayweek__day-header")).toHaveCount(1);
  await page.getByRole("tab", { name: "Month" }).click();
  await expect(page.locator(".ww-month__day")).toHaveCount(42);
  await expect(page.getByRole("tab", { name: "Month" })).toHaveAttribute("aria-selected", "true");
  expect((await log(page)).filter((e) => e.type === "view").map((e) => e.view)).toEqual(["day", "month"]);
});

test("navigates with the toolbar and the date picker", async ({ page }) => {
  await page.goto("/?view=month");
  const toggle = page.getByRole("button", { name: "Choose date" });
  const before = await toggle.textContent();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(toggle).not.toHaveText(before!);

  await toggle.click();
  const dialog = page.getByRole("dialog", { name: "Choose date" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Previous month" }).click();
  await dialog.locator(".ww-popover__day:not(.ww-popover__day--outside)", { hasText: /^15$/ }).click();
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

  const [created] = (await log(page)).filter((e) => e.type === "create");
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

  const [change] = (await log(page)).filter((e) => e.type === "change");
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

  const [change] = (await log(page)).filter((e) => e.type === "change");
  expect([localTime(change.start!), localTime(change.end!)]).toEqual(["9:00", "10:00"]);
});

test("moves an event to another day in the month view", async ({ page }) => {
  await page.goto("/?view=month");
  const source = page.locator(".ww-month__event", { hasText: "Standup" });
  const todayIndex = Number(await page.locator(".ww-month__day[data-today]").getAttribute("data-index"));
  const target = page.locator(`.ww-month__day[data-index="${todayIndex + 1}"]`);
  await source.dragTo(target);

  const [change] = (await log(page)).filter((e) => e.type === "change");
  const start = new Date(change.start!);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  expect(start.toDateString()).toBe(tomorrow.toDateString());
  expect(localTime(change.start!)).toBe("9:00");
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

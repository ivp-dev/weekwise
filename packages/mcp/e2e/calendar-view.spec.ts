import { expect, test, type Locator, type Page } from "@playwright/test";

// the view shows Berlin time wherever the viewer is
test.use({ timezoneId: "America/New_York" });

const messages = (page: Page) => page.evaluate(() => (window as unknown as { __messages: string[] }).__messages);

/** Height of an hour: it depends on the calendar's width. The planning meeting lasts two hours. */
async function hourHeight(page: Page) {
  const box = await page.frameLocator("iframe").locator(".ww-event", { hasText: "Planning" }).boundingBox();
  if (!box) throw new Error("The planning meeting is not visible.");
  return box.height / 2;
}

/** Drags an event's middle by `dy` pixels. */
async function drag(page: Page, event: Locator, dy: number) {
  await event.scrollIntoViewIfNeeded();
  const box = await event.boundingBox();
  if (!box) throw new Error("The event is not visible.");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 5 });
  await page.mouse.move(x, y + dy, { steps: 5 });
  await page.mouse.up();
}

test("shows busy time and proposals, with the first proposal selected", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await expect(view.getByRole("heading", { name: "Design review with Anna" })).toBeVisible();
  await expect(view.locator(".ww-event.wwa-busy", { hasText: "Planning" })).toHaveCount(1);
  await expect(view.locator(".ww-event.wwa-candidate")).toHaveCount(2);
  await expect(view.locator(".ww-event.wwa-selected")).toHaveCount(1);
  await expect(view.locator(".wwa-choice")).toHaveText("Tue 8 December · 14:00–15:00 · 1 hr");
  // busy time shows its time first, then what it is
  await expect(view.locator(".ww-event.wwa-busy", { hasText: "Planning" })).toContainText(
    /\d{2}:\d{2}–\d{2}:\d{2}Planning/
  );
});

test("sends the moved proposal to the chat in the calendar's zone", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await drag(page, view.locator(".ww-event.wwa-selected"), await hourHeight(page));
  await expect(view.locator(".wwa-choice")).toHaveText("Tue 8 December · 15:00–16:00 · 1 hr");

  await view.getByRole("button", { name: "Confirm" }).click();
  await expect(view.getByRole("button", { name: "Chosen" })).toBeDisabled();
  await expect(page.locator(".bubble--user")).toHaveCount(1);
  expect(await messages(page)).toEqual([
    "I choose 08/12/2026, 15:00 - 16:00 (2026-12-08T15:00:00+01:00 – 2026-12-08T16:00:00+01:00, Europe/Berlin).",
  ]);
});

test("keeps busy time in place and warns when the choice overlaps it", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  const planning = view.locator(".ww-event.wwa-busy", { hasText: "Planning" });
  const hour = await hourHeight(page);
  // its place in the day column, which scrolling does not change
  const top = () => planning.evaluate((element) => (element as HTMLElement).offsetTop);
  const before = await top();
  await drag(page, planning, 2 * hour);
  expect(await top()).toBe(before);

  // 14:00 → 11:00, over the planning meeting
  await drag(page, view.locator(".ww-event.wwa-selected"), -3 * hour);
  await expect(view.locator(".wwa-choice")).toContainText("11:00–12:00");
  await expect(view.locator(".wwa-warning")).toHaveText(" · overlaps Planning");
});

test("speaks the language the model asked for and follows the host's theme", async ({ page }) => {
  await page.goto("/?theme=dark&locale=ru");
  const view = page.frameLocator("iframe");
  await expect(view.getByRole("button", { name: "Подтвердить" })).toBeVisible();
  await expect(view.locator(".ww-event.wwa-selected")).toContainText("14:00–15:00");
  await expect(view.locator("html")).toHaveAttribute("data-theme", "dark");
  // a busy day starts before the visible hours; its title stays in view
  await expect(view.locator(".ww-event.wwa-busy", { hasText: "Offsite" })).toContainText("весь день");
  await view.getByRole("button", { name: "Подтвердить" }).click();
  await expect(view.getByRole("button", { name: "Выбрано" })).toBeDisabled();
  expect(await messages(page)).toEqual([
    "Выбираю 08.12.2026, 14:00 - 15:00 (2026-12-08T14:00:00+01:00 – 2026-12-08T15:00:00+01:00, Europe/Berlin).",
  ]);
});

test("disables the days off", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  // Monday–Friday in the fixture: Saturday and Sunday are off
  await expect(view.locator(".ww-dayweek__drawer[data-disabled]")).toHaveCount(2);
});

test("sums up each month day and opens a clicked day in the week", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await view.getByRole("tab", { name: "Month" }).click();
  await expect(view.getByRole("tab", { name: "Month" })).toHaveAttribute("aria-selected", "true");
  await expect(view.locator(".wwa-hint")).toContainText("Click a day");

  // a day is a button named by its date, with onDayClick
  const day = (n: number) => view.getByRole("button", { name: `${n} December 2026`, exact: true });
  // no event bars: how many times are proposed, the chosen one, and when the user is busy
  await expect(view.locator(".ww-month__event")).toHaveCount(0);
  await expect(day(8)).toContainText("1 option");
  await expect(day(8)).toContainText("chosen 14:00");
  await expect(day(9)).toContainText("busy 12:00–13:00");
  await expect(day(10)).toContainText("busy all day");

  // the 17th: a Thursday, the week after the proposals
  await day(17).click();
  await expect(view.getByRole("tab", { name: "Week" })).toHaveAttribute("aria-selected", "true");
  await expect(view.locator(".ww-toolbar")).toContainText("14");
  await expect(view.locator(".ww-event.wwa-candidate")).toHaveCount(0);
  await expect(view.locator(".wwa-hint")).toContainText("Drag, resize");
});

test("locks the calendar once the time is sent", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await view.getByRole("button", { name: "Confirm" }).click();
  await expect(view.locator(".ww-calendar--disabled")).toHaveCount(1);
});

test("brings Temporal where the browser has none", async ({ page }) => {
  await page.goto("/?temporal=none");
  const view = page.frameLocator("iframe");
  // the built-in Temporal was removed before the view ran, and the view set the polyfill
  await expect(view.locator("html")).toHaveJSProperty("ownerDocument.defaultView.__noTemporal", true);
  await drag(page, view.locator(".ww-event.wwa-selected"), await hourHeight(page));
  await view.getByRole("button", { name: "Confirm" }).click();
  expect(await messages(page)).toEqual([
    "I choose 08/12/2026, 15:00 - 16:00 (2026-12-08T15:00:00+01:00 – 2026-12-08T16:00:00+01:00, Europe/Berlin).",
  ]);
});

import { expect, test, type Locator, type Page } from "@playwright/test";

type LogEntry = { type: string; id?: string; start?: string; end?: string; allDay?: boolean };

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
/** Days from today to the date of `iso`, by the calendar. */
const daysFromToday = (iso: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(iso);
  date.setHours(0, 0, 0, 0);
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
};

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

/** Drags from one point to another in steps, as a person would. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 3, from.y + 3, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

/**
 * The week with all-day events: Holiday today, Conference from tomorrow for two days.
 * Returns the index of today's column and of a day next to it in the same week.
 */
async function openAllDay(page: Page) {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/?allDay");
  await expect(page.locator(".ww-allday")).toBeVisible();
  const today = Number(await page.locator(".ww-allday__cell[data-today]").getAttribute("data-index"));
  return { today, other: today < 6 ? today + 1 : today - 1 };
}

const cellCentre = async (page: Page, index: number) => {
  const box = await boxOf(page.locator(`.ww-allday__cell[data-index="${index}"]`));
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const bar = (page: Page, title: string) => page.locator(".ww-allday__event[data-key]", { hasText: title });

test("shows all-day events in a row above the timeline", async ({ page }) => {
  const { today } = await openAllDay(page);
  await expect(page.locator(".ww-allday__label")).toHaveText("All day");
  await expect(bar(page, "Holiday")).toHaveCSS("grid-column-start", String(today + 2));
  await expect(page.locator(".ww-dayweek__drawer .ww-event", { hasText: "Holiday" })).toHaveCount(0);
});

test("moves an all-day event along the row", async ({ page }) => {
  const { today, other } = await openAllDay(page);
  const box = await boxOf(bar(page, "Holiday"));
  await drag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, await cellCentre(page, other));

  const change = await first(page, "change");
  expect(change).toMatchObject({ id: "5", allDay: true });
  expect([daysFromToday(change.start!), daysFromToday(change.end!)]).toEqual([other - today, other - today + 1]);
  expect(localTime(change.start!)).toBe("0:00");
  await expect(bar(page, "Holiday")).toHaveCSS("grid-column-start", String(other + 2));
});

test("makes an all-day event dropped on the timeline an hour there", async ({ page }) => {
  const { today } = await openAllDay(page);
  await page.locator(".ww-dayweek__body").evaluate((el) => (el.scrollTop = 9 * 60));
  const viewport = await boxOf(page.locator(".ww-dayweek__viewport"));
  const column = await boxOf(page.locator(`.ww-dayweek__drawer[data-index="${today}"]`));
  const box = await boxOf(bar(page, "Holiday"));

  // into the timeline at once: near its edge the timeline scrolls
  const x = column.x + column.width / 2;
  const y = viewport.y + 11 * 60 + 10;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2, { steps: 3 });
  await page.mouse.move(x, y - 5);
  await page.mouse.move(x, y, { steps: 3 });
  await page.mouse.up();

  const change = await first(page, "change");
  expect(change).toMatchObject({ id: "5", allDay: false });
  expect([localTime(change.start!), localTime(change.end!)]).toEqual(["11:00", "12:00"]);
  await expect(bar(page, "Holiday")).toHaveCount(0);
  await expect(page.locator(".ww-dayweek__drawer .ww-event", { hasText: "Holiday" })).toBeVisible();
});

test("makes an event of the timeline dropped in the row all-day", async ({ page }) => {
  const { today, other } = await openAllDay(page);
  await page.locator(".ww-dayweek__body").evaluate((el) => (el.scrollTop = 8 * 60));
  const standup = page.locator(".ww-dayweek__drawer .ww-event", { hasText: "Standup" });
  const box = await boxOf(standup);

  await drag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, await cellCentre(page, other));

  const change = await first(page, "change");
  expect(change).toMatchObject({ id: "1", allDay: true });
  expect([daysFromToday(change.start!), daysFromToday(change.end!)]).toEqual([other - today, other - today + 1]);
  await expect(bar(page, "Standup")).toHaveCSS("grid-column-start", String(other + 2));
});

test("draws a new all-day event along the row", async ({ page }) => {
  const { today, other } = await openAllDay(page);
  const from = Math.min(today, other);
  const start = await cellCentre(page, from);
  const end = await cellCentre(page, from + 1);
  // the lower edge of the cells, under the bars
  const y = (await boxOf(page.locator(".ww-allday"))).y + (await boxOf(page.locator(".ww-allday"))).height - 3;

  await drag(page, { x: start.x, y }, { x: end.x, y });

  const created = await first(page, "create");
  expect(created.allDay).toBe(true);
  expect([daysFromToday(created.start!), daysFromToday(created.end!)]).toEqual([from - today, from - today + 2]);
  await expect(bar(page, "New event")).toHaveCSS("grid-column-end", "span 2");
});

test.describe("by touch", () => {
  test.use({ hasTouch: true });

  /** A finger held on `from` until the gesture takes, then moved to `to` and lifted. */
  async function hold(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", point?: { x: number; y: number }) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [{ ...point, id: 1 }] : [] });
    await touch("touchStart", from);
    await page.waitForTimeout(650);
    for (let step = 1; step <= 10; step++) {
      await touch("touchMove", {
        x: from.x + ((to.x - from.x) * step) / 10,
        y: from.y + ((to.y - from.y) * step) / 10,
      });
    }
    await touch("touchEnd");
  }

  test("moves the same all-day event twice in a row", async ({ page }) => {
    const { today, other } = await openAllDay(page);
    const centre = async () => {
      const box = await boxOf(bar(page, "Holiday"));
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };

    await hold(page, await centre(), await cellCentre(page, other));
    await expect(bar(page, "Holiday")).toHaveCSS("grid-column-start", String(other + 2));
    // the bars drawn during the first gesture must not swallow the end of it
    await hold(page, await centre(), await cellCentre(page, today));
    await expect(bar(page, "Holiday")).toHaveCSS("grid-column-start", String(today + 2));
    expect((await log(page)).filter((e) => e.type === "change")).toHaveLength(2);
  });
});

/** The opacity of every event drawn, by its key: the least of its parts. */
const opacities = (page: Page) =>
  page.evaluate(() => {
    const byKey: Record<string, number> = {};
    for (const element of document.querySelectorAll<HTMLElement>("[data-key]:not([aria-hidden])")) {
      const key = element.dataset.key ?? "";
      byKey[key] = Math.min(byKey[key] ?? 1, Number(getComputedStyle(element).opacity));
    }
    return byKey;
  });

for (const view of ["Week", "Month"]) {
  for (const allDay of [true, false]) {
    test(`dims the other events while ${allDay ? "an all-day" : "a timed"} one is moved: ${view}`, async ({ page }) => {
      await openAllDay(page);
      await page
        .getByRole("button", { name: view })
        .or(page.getByRole("button", { name: view, exact: true }))
        .first()
        .click();
      const event = page.locator("[data-key]", { hasText: allDay ? "Conference" : "Standup" }).first();
      const key = await event.getAttribute("data-key");
      if (key === null) throw new Error("No key");
      await event.scrollIntoViewIfNeeded();
      const box = await boxOf(event);
      const from = { x: box.x + Math.min(box.width / 2, 40), y: box.y + box.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      // within its day, then on another one
      for (const x of [from.x + 12, from.x + (from.x > 800 ? -190 : 190)]) {
        await page.mouse.move(x, from.y, { steps: 5 });
        await expect
          .poll(async () => {
            const { [key]: moved, ...others } = await opacities(page);
            return moved > 0.35 && Object.values(others).length > 0 && Object.values(others).every((o) => o === 0.35);
          })
          .toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect.poll(async () => Object.values(await opacities(page)).every((o) => o === 1)).toBe(true);
      await page.mouse.up();
    });
  }
}

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** The All Day story: the week of 13 May 2024, all-day events in the row above the timeline. */
async function openAllDay(page: Page) {
  // tall enough for the timeline down to the morning without scrolling the page
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/?story=calendar--all-day");
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();
  return page.locator("[data-all-day-row]");
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

/** Centre of the day column `index` (0 is Monday) of the row, at the height of `y`. */
async function dayX(page: Page, index: number) {
  const column = await boxOf(page.locator("[data-day-index]").nth(index));
  return column.x + column.width / 2;
}

/** Drags from one point to another in steps, as a person would. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 3, from.y + 3, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

const bar = (row: Locator, title: string) => row.locator("[data-key]", { hasText: title });

test("moves an all-day event along the row by the days it is dragged", async ({ page }) => {
  const row = await openAllDay(page);
  const offsite = bar(row, "Team offsite");
  await expect(offsite).toHaveCSS("grid-column-start", "4");

  // grabbed by its first day (Wednesday), dropped on Thursday
  const box = await boxOf(offsite);
  await drag(
    page,
    { x: (await dayX(page, 2)) - 20, y: box.y + box.height / 2 },
    {
      x: (await dayX(page, 3)) - 20,
      y: box.y + box.height / 2,
    }
  );

  await expect(offsite).toHaveCSS("grid-column-start", "5");
  await expect(offsite).toHaveCSS("grid-column-end", "span 3");
});

test("stretches an all-day event by its edge into other days", async ({ page }) => {
  const row = await openAllDay(page);
  const offsite = bar(row, "Team offsite");
  const box = await boxOf(offsite);

  await drag(
    page,
    { x: box.x + box.width - 2, y: box.y + box.height / 2 },
    {
      x: await dayX(page, 5),
      y: box.y + box.height / 2,
    }
  );

  await expect(offsite).toHaveCSS("grid-column-start", "4");
  await expect(offsite).toHaveCSS("grid-column-end", "span 4");
});

test("an all-day event dropped on the timeline becomes an hour there", async ({ page }) => {
  const row = await openAllDay(page);
  const holiday = bar(row, "Holiday");
  const box = await boxOf(holiday);
  const sunday = page.locator("[data-day-index='6']");
  const sundayBox = await boxOf(sunday);

  await drag(
    page,
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    {
      x: sundayBox.x + sundayBox.width / 2,
      // ten minutes past three: the column holds the whole day
      y: sundayBox.y + (sundayBox.height / (24 * 60)) * (3 * 60 + 10),
    }
  );

  await expect(bar(row, "Holiday")).toHaveCount(0);
  const card = sunday.locator("[data-drag-source]", { hasText: "Holiday" });
  // an hour from the row it was dropped on
  await expect(card).toContainText("03:00 – 04:00");
});

test("an event of the timeline dropped in the row becomes all-day", async ({ page }) => {
  const row = await openAllDay(page);
  const monday = page.locator("[data-day-index='0']");
  const standup = monday.locator("[data-drag-source]", { hasText: "Morning standup" });
  const box = await boxOf(standup);
  const rowBox = await boxOf(row);
  // Monday has a free lane under the conference: the event shows there, not in "+N more"

  await drag(
    page,
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    {
      x: await dayX(page, 0),
      y: rowBox.y + rowBox.height - 8,
    }
  );

  const moved = bar(row, "Morning standup");
  await expect(moved).toHaveCSS("grid-column-start", "2");
  await expect(moved).toHaveCSS("grid-column-end", "span 1");
  await expect(monday.locator("[data-drag-source]", { hasText: "Morning standup" })).toHaveCount(0);
});

test("draws a new all-day event along the row", async ({ page }) => {
  const row = await openAllDay(page);
  await page.getByRole("button", { name: "All day" }).click();
  const rowBox = await boxOf(row);
  // the bottom of the expanded row: no bar under Monday and Tuesday there
  const y = rowBox.y + rowBox.height - 10;

  await drag(page, { x: await dayX(page, 0), y }, { x: await dayX(page, 1), y });

  const created = row.locator("[data-key]", { hasText: "New event" });
  await expect(created).toHaveCSS("grid-column-start", "2");
  await expect(created).toHaveCSS("grid-column-end", "span 2");
});

// two other events take the lanes of the collapsed row on the days it is stretched or cut to
for (const days of [-1, 1]) {
  test(`keeps an event in sight while its start is moved by ${days} day, and after`, async ({ page }) => {
    const row = await openAllDay(page);
    const bar = row.locator("[data-key]", { hasText: "Team offsite" });
    const cell = await row.locator('[class*="allDayCell"]').first().boundingBox();
    const before = await bar.boundingBox();
    const edge = await bar.locator("[data-edge=start]").boundingBox();
    if (!cell || !before || !edge) throw new Error("No bar");
    const x = edge.x + edge.width / 2;
    const y = edge.y + edge.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + days * cell.width + 20, y, { steps: 6 });
    const isMoved = async () => {
      await expect(bar).toHaveCount(1);
      const box = await bar.boundingBox();
      expect(Math.abs((box?.x ?? 0) - before.x - days * cell.width)).toBeLessThan(8);
      expect(Math.abs((box?.width ?? 0) - before.width + days * cell.width)).toBeLessThan(8);
    };
    await isMoved();
    // in the same lane, and the only one that is not dimmed
    expect((await bar.boundingBox())?.y).toBe(before.y);
    const other = row.locator("[data-key]", { hasText: "Code freeze" }).first();
    await expect.poll(() => other.evaluate((element) => Number(getComputedStyle(element).opacity))).toBeLessThan(0.5);
    await expect(bar).toHaveCSS("opacity", "1");
    await page.mouse.up();
    await isMoved();
    expect((await bar.boundingBox())?.y).toBe(before.y);
    await expect(other).toHaveCSS("opacity", "1");
  });
}

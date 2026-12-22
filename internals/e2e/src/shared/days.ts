import { expect, test, type Locator, type Page } from "@playwright/test";

/** A calendar on Friday 17 May 2024 with events around the weekend: the React story and the DOM demo. */
interface DaysPage {
  /** Opens its week view: `days` in a row in place of the week, with or without weekends. */
  open: (page: Page, options: { days?: number; hideWeekends?: boolean }) => Promise<void>;
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

const cards = (page: Page, title: string) => page.locator("[data-key]", { hasText: title });
/** The days' headings or, in the month, their numbers: buttons whose name ends with the whole date. */
const days = (page: Page) => page.getByRole("button", { name: /(^|, )\d{1,2} \p{L}+ 2024$/u });
const day = (page: Page, date: string) => page.getByRole("button", { name: new RegExp(`(^|, )${date} 2024$`) });
const datesOf = async (page: Page) => (await days(page).allTextContents()).map((text) => Number(/\d+/.exec(text)?.[0]));

/** Drags from a point of `from` sideways to the middle of the day `date`, `down` pixels below. */
async function dragTo(page: Page, from: { x: number; y: number }, date: string, down = 0) {
  const target = await boxOf(day(page, date));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 4, from.y + 3, { steps: 3 });
  await page.mouse.move(target.x + target.width / 2, from.y + down, { steps: 12 });
  await page.mouse.up();
}

async function middleOf(locator: Locator) {
  const { x, y, height, width } = await boxOf(locator);
  return { x: x + Math.min(20, width / 2), y: y + height / 2 };
}

/** Whether an event is in the column of a day. */
const expectInDay = async (page: Page, event: Locator, date: string) =>
  expect
    .poll(async () => {
      const box = await boxOf(event);
      const column = await boxOf(day(page, date));
      const middle = box.x + box.width / 2;
      return Math.abs(middle - (column.x + column.width / 2)) < 40;
    })
    .toBe(true);

/** The same behaviour in both packages: some days in a row, and days hidden. */
export function testDays({ open }: DaysPage) {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1700 });
  });

  test("shows the week without its weekend, events across it on both sides", async ({ page }) => {
    await open(page, { hideWeekends: true });
    await expect.poll(() => datesOf(page)).toEqual([13, 14, 15, 16, 17]);
    await expect(cards(page, "Hike")).toHaveCount(0);

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect.poll(() => datesOf(page)).toEqual([20, 21, 22, 23, 24]);
    await expectInDay(page, cards(page, "Migration"), "20 May");
  });

  test("shows three days in a row, and goes by as many", async ({ page }) => {
    await open(page, { days: 3 });
    await expect.poll(() => datesOf(page)).toEqual([17, 18, 19]);
    await expect(page.getByText("3 days", { exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect.poll(() => datesOf(page)).toEqual([20, 21, 22]);
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect.poll(() => datesOf(page)).toEqual([17, 18, 19]);
  });

  test("draws a bar across the hidden weekend whole", async ({ page }) => {
    await open(page, { days: 3, hideWeekends: true });
    await expect.poll(() => datesOf(page)).toEqual([17, 20, 21]);
    await expect(cards(page, "Trip")).toHaveCount(1);
    const bar = await boxOf(cards(page, "Trip"));
    const friday = await boxOf(day(page, "17 May"));
    const monday = await boxOf(day(page, "20 May"));
    expect(bar.x).toBeLessThan(friday.x + friday.width / 2);
    expect(bar.x + bar.width).toBeGreaterThan(monday.x + monday.width / 2);
    await expect(cards(page, "Migration")).toHaveCount(2);
  });

  test("moves an event over the hidden weekend by the pointer", async ({ page }) => {
    await open(page, { days: 3, hideWeekends: true });
    await dragTo(page, await middleOf(cards(page, "Review")), "20 May");
    await expectInDay(page, cards(page, "Review"), "20 May");

    // the trip goes by the three days between them: Monday to Thursday
    const bar = await boxOf(cards(page, "Trip"));
    await dragTo(page, { x: bar.x + 40, y: bar.y + bar.height / 2 }, "20 May");
    await expect
      .poll(async () => {
        const moved = await boxOf(cards(page, "Trip"));
        return moved.x > bar.x + 100;
      })
      .toBe(true);
  });

  test("stretches an event over the hidden weekend", async ({ page }) => {
    await open(page, { days: 3, hideWeekends: true });
    const review = await boxOf(cards(page, "Review"));
    await dragTo(page, { x: review.x + 30, y: review.y + review.height - 2 }, "20 May", 60);
    await expect(cards(page, "Review")).toHaveCount(2);
    await expectInDay(page, cards(page, "Review").last(), "20 May");
  });

  test("moves an event over the hidden weekend by the keyboard, focused there", async ({ page }) => {
    await open(page, { days: 3, hideWeekends: true });
    const review = page.locator('[data-key="w1"] [role=button], [data-key="w1"][role=button]').first();
    await review.focus();
    await page.keyboard.press("Alt+ArrowRight");
    await expectInDay(page, cards(page, "Review"), "20 May");
    await expect(review).toBeFocused();
    await page.keyboard.press("Alt+ArrowLeft");
    await expectInDay(page, cards(page, "Review"), "17 May");
  });

  test("leaves the weekends out of the month, and moves events there", async ({ page }) => {
    await open(page, { hideWeekends: true });
    await page.getByText("Month", { exact: true }).first().click();
    await expect(days(page)).toHaveCount(30);
    const friday = await boxOf(day(page, "17 May"));
    const thursday = await boxOf(day(page, "16 May"));
    expect(friday.y).toBe(thursday.y);

    const from = await middleOf(cards(page, "Review"));
    const target = await boxOf(day(page, "28 May"));
    await dragTo(page, from, "28 May", target.y + 40 - from.y);
    await expect
      .poll(async () => {
        const box = await boxOf(cards(page, "Review"));
        return box.y > target.y && box.x > target.x - 40 && box.x < target.x + 100;
      })
      .toBe(true);
  });

  test("begins the days at the one picked in the date picker", async ({ page }) => {
    await open(page, { days: 3, hideWeekends: true });
    await page.getByRole("button", { name: /^Choose date/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /23 May 2024/ })
      .click();
    await page.keyboard.press("Escape");
    await expect.poll(() => datesOf(page)).toEqual([23, 24, 27]);
  });
}

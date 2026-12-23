import { expect, test, type Locator, type Page } from "@playwright/test";

/** An agenda on Wednesday 15 May 2024: the React story and the DOM demo. */
interface AgendaPage {
  open: (page: Page, options?: { period?: "month" | "week"; emptyDays?: boolean }) => Promise<void>;
}

const list = (page: Page) => page.locator("[data-ww-scroll]");
/** The days listed: their headings, buttons named by the whole date. */
const days = (page: Page) => list(page).getByRole("button", { name: /2024$/ });
const day = (page: Page, date: string) => list(page).getByRole("button", { name: `${date} 2024` });
const datesOf = async (page: Page) => (await days(page).allTextContents()).map((text) => Number.parseInt(text, 10));
const rows = (page: Page, title: string) => list(page).locator("li [data-key]", { hasText: title });

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

/** How far the heading of a day is below the top of the list. */
const topOf = async (page: Page, date: string) => (await boxOf(day(page, date))).y - (await boxOf(list(page))).y;

/** The same behaviour in both packages. */
export function testAgenda({ open }: AgendaPage) {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 520 });
    await page.clock.setFixedTime(new Date(2024, 4, 15, 12, 40));
  });

  test("lists the events by day, and opens at today", async ({ page }) => {
    await open(page);
    await expect.poll(() => datesOf(page)).toEqual([3, 6, 8, 13, 15, 16, 17, 20, 21, 22, 23, 27, 30]);
    await expect.poll(() => topOf(page, "15 May")).toBeLessThan(20);
    await expect(rows(page, "Trip")).toHaveText([/day 1 of 4/, /day 2 of 4/, /day 3 of 4/, /day 4 of 4/]);
    await expect(rows(page, "Night shift")).toHaveText([/from 22:00/, /until 06:00/]);

    // the line of the current time is between the call and the review
    const now = await boxOf(list(page).getByText("12:40", { exact: true }));
    expect(now.y).toBeGreaterThan((await boxOf(rows(page, "Client call"))).y);
    expect(now.y).toBeLessThan((await boxOf(rows(page, "Design review"))).y);
  });

  test("draws the current time down the event under way", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2024, 4, 15, 14, 45));
    await open(page);
    const event = await boxOf(rows(page, "Design review"));
    const now = await boxOf(list(page).getByText("14:45", { exact: true }));
    expect((now.y + now.height / 2 - event.y) / event.height).toBeCloseTo(0.75, 1);
  });

  test("draws the line of the current time whole, behind the time and the title", async ({ page }) => {
    for (const minute of [15, 30]) {
      await page.clock.setFixedTime(new Date(2024, 4, 15, 14, minute));
      await open(page);
      const row = rows(page, "Design review");
      const { y, height } = await boxOf(row);
      const time = await boxOf(row.getByText("14:00 – 15:00"));
      const card = await boxOf(row.locator(".ww-event-card"));
      const lineAt = (x: number) =>
        page.screenshot({
          clip: { x: Math.ceil(x), y: Math.round(y + (height * minute) / 60) - 3, width: 3, height: 6 },
        });
      const free = await lineAt(time.x + time.width + 2);
      // the end of the box of the time, and between the dot and the title
      expect((await lineAt(time.x + time.width - 6)).equals(free)).toBe(true);
      expect((await lineAt(card.x + 19)).equals(free)).toBe(true);
    }
  });

  test("lines the events up across the days", async ({ page }) => {
    await open(page);
    const boxes = await Promise.all(["Design review", "Night shift"].map((title) => boxOf(rows(page, title).first())));
    expect(boxes[0].x).toBeCloseTo(boxes[1].x, 0);
    expect(boxes[0].width).toBeCloseTo(boxes[1].width, 0);
  });

  test("keeps a card of the user's own over the line of the current time", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2024, 4, 17, 3, 0));
    await open(page);
    const row = rows(page, "Night shift").last();
    // what renderEvent gives instead of the default card has none of its styles
    await row.locator(".ww-event-card").evaluate((element: HTMLElement) => {
      element.className = "own-card";
      element.style.cssText = "width: 120px; height: 24px; background: rgb(0, 128, 128)";
    });
    await row.hover();
    const box = await boxOf(row.locator(".own-card"));
    // a little inside the card: the pixels at its edges are shared with what is beside it
    const clip = { x: Math.ceil(box.x) + 2, y: Math.ceil(box.y) + 2, width: 110, height: 18 };
    const covered = await page.screenshot({ clip });
    // the same picture without the line and the time: nothing of them was over the card
    await row.evaluate((element) => {
      for (const child of element.querySelectorAll<HTMLElement>(":scope > :not(:has(.own-card))"))
        child.style.visibility = "hidden";
    });
    expect((await page.screenshot({ clip })).equals(covered)).toBe(true);
  });

  test("goes to another month at its top, and back to today by the button", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect.poll(() => datesOf(page)).toEqual([3, 10, 17, 24]);
    expect(await list(page).evaluate((element) => element.scrollTop)).toBe(0);

    await page.getByRole("button", { name: "Today", exact: true }).click();
    await expect.poll(() => topOf(page, "15 May")).toBeLessThan(20);
    await list(page).evaluate((element) => element.scrollTo(0, 0));
    await page.getByRole("button", { name: "Today", exact: true }).click();
    await expect.poll(() => topOf(page, "15 May")).toBeLessThan(20);
  });

  test("lists a week, with its empty days", async ({ page }) => {
    await open(page, { period: "week", emptyDays: true });
    await expect.poll(() => datesOf(page)).toEqual([13, 14, 15, 16, 17, 18, 19]);
    await expect(list(page).getByText("No events")).toHaveCount(3);
  });

  test("goes through the events by the arrows, each day of a long one", async ({ page }) => {
    await open(page);
    await rows(page, "Night shift").last().focus();
    for (const event of [rows(page, "Trip").first(), rows(page, "Planning").nth(2), rows(page, "Trip").nth(1)]) {
      await page.keyboard.press("ArrowDown");
      await expect(event).toBeFocused();
      await expect(event).toBeInViewport();
    }
    await page.keyboard.press("ArrowRight");
    await expect(rows(page, "Trip").nth(2)).toBeFocused();
  });

  test("moves an event to the next day by the keyboard, focused there", async ({ page }) => {
    await open(page);
    await rows(page, "Demo").focus();
    await page.keyboard.press("Alt+ArrowRight");
    await expect(day(page, "31 May")).toBeVisible();
    await expect(rows(page, "Demo")).toBeFocused();
  });

  test("deletes an event, and keeps its place in the list", async ({ page }) => {
    await open(page);
    await rows(page, "Interview").focus();
    const top = await list(page).evaluate((element) => element.scrollTop);
    await page.keyboard.press("Delete");
    await expect(rows(page, "Interview")).toHaveCount(0);
    await expect(rows(page, "Trip").nth(1)).toBeFocused();
    expect(Math.abs((await list(page).evaluate((element) => element.scrollTop)) - top)).toBeLessThan(60);
  });

  test("opens a day in the day view", async ({ page }) => {
    await open(page);
    await day(page, "16 May").click();
    await expect(page.getByText("16 May 2024").first()).toBeVisible();
    await expect(page.locator("[data-key]", { hasText: "Night shift" })).toHaveCount(1);
  });

  test("puts the time under the event on a phone, opened at today too", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await open(page);
    // the rows there are of another height: the list is not left where it opened in the wide layout
    await expect.poll(() => topOf(page, "15 May").then(Math.abs)).toBeLessThan(16);
    const time = await boxOf(rows(page, "Design review").getByText("14:00 – 15:00"));
    const title = await boxOf(rows(page, "Design review").getByText("Design review"));
    expect(time.y).toBeGreaterThanOrEqual(title.y + title.height - 4);
    expect(await list(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  });
}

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

/** How many pixels of each column of a part of the page are red, as the line of the current time is. */
async function redOf(page: Page, clip: { x: number; y: number; width: number; height: number }) {
  const picture = (await page.screenshot({ clip, scale: "css" })).toString("base64");
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas to read the picture with");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    return Array.from({ length: image.width }, (_, x) => {
      let red = 0;
      for (let y = 0; y < image.height; y++) {
        const at = (y * image.width + x) * 4;
        if (pixels[at] - Math.max(pixels[at + 1], pixels[at + 2]) > 60) red++;
      }
      return red;
    });
  }, picture);
}

/** The unbroken parts of a line: the columns of one thickness beside each other. */
function runsOf(columns: number[]) {
  const runs: { from: number; to: number; thickness: number }[] = [];
  columns.forEach((thickness, x) => {
    const last = runs.at(-1);
    if (thickness === 0) return;
    if (last && last.to === x && last.thickness === thickness) last.to = x + 1;
    else runs.push({ from: x, to: x + 1, thickness });
  });
  return runs;
}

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

  test("draws the line of the current time whole, but for the text it would strike out", async ({ page }) => {
    /** The runs of the line across the row, in pixels from the start of its time. */
    const runsAt = async (minute: number) => {
      await page.clock.setFixedTime(new Date(2024, 4, 15, 14, minute));
      await open(page);
      const row = rows(page, "Design review");
      const { x, y, width, height } = await boxOf(row);
      const start = Math.ceil((await boxOf(row.getByText("14:00 – 15:00"))).x);
      const clip = { x: start, y: Math.round(y + (height * minute) / 60) - 3, width: 0, height: 6 };
      // up to the button of the story's card
      clip.width = Math.floor(x + width - 60) - start;
      const columns = await redOf(page, clip);
      return { runs: runsOf(columns), width: clip.width };
    };

    // over the text: whole, and of the same thickness everywhere
    const above = await runsAt(9);
    expect(above.runs).toEqual([{ from: 0, to: above.width, thickness: 2 }]);

    // through the middle of the text: broken by it, whole between the time and the title and after them
    const { runs, width } = await runsAt(30);
    expect(runs.length).toBeGreaterThan(1);
    expect(runs.some(({ from, to }) => to - from > 10 && to < width / 2)).toBe(true);
    const last = runs.at(-1);
    expect(last?.to).toBe(width);
    expect((last?.to ?? 0) - (last?.from ?? 0)).toBeGreaterThan(width / 2);
  });

  test("leaves the text of a badge in a card as it is under the line of the current time", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2024, 4, 15, 14, 30));
    await open(page);
    /** How much of a badge in the card of the event is its background. */
    const backgroundIn = async (title: string) => {
      const card = rows(page, title).first().locator(".ww-event-card");
      await card.evaluate((element) => {
        const badge = document.createElement("span");
        badge.className = "test-badge";
        badge.style.cssText = "display: inline-block; padding: 0 6px; background: rgb(200, 0, 0); color: #fff";
        badge.textContent = "Badge";
        element.append(badge);
      });
      const { x, y, width, height } = await boxOf(card.locator(".test-badge"));
      const clip = { x: Math.ceil(x) + 1, y: Math.ceil(y) + 1, width: Math.floor(width) - 3, height: height - 3 };
      const columns = await redOf(page, clip);
      return columns.reduce((sum, red) => sum + red, 0) / (clip.width * clip.height);
    };
    const usual = await backgroundIn("Client call");
    expect(usual).toBeGreaterThan(0.5);
    expect(await backgroundIn("Design review")).toBeCloseTo(usual, 1);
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

import { expect, test, type Locator, type Page } from "@playwright/test";

/** The day of a clinic, split into its resources: the same in the React story and the DOM demo. */
interface ColumnsPage {
  open: (page: Page) => Promise<void>;
  /** The row of all-day events. */
  allDayRow: string;
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

/**
 * Where the vertical lines between `left` and `right` are, on the screen at each of the heights `ys`:
 * what is a pixel wide and darker than both sides of it, whatever draws it (a border, a pseudo-element,
 * a shadow). In the pixels of the device: a screenshot scaled down to those of CSS blurs the lines.
 */
async function linesAt(page: Page, ys: number[], left: number, right: number) {
  const image = `data:image/png;base64,${(await page.screenshot()).toString("base64")}`;
  return page.evaluate(
    async ([src, heights, from, to]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("No canvas");
      context.drawImage(img, 0, 0);
      const scale = devicePixelRatio;
      return heights.map((y) => {
        const { data } = context.getImageData(0, Math.round(y * scale), img.width, 1);
        const light = (x: number) => (data[x * 4] ?? 0) + (data[x * 4 + 1] ?? 0) + (data[x * 4 + 2] ?? 0);
        const lines: number[] = [];
        for (let x = Math.ceil(from * scale); x < to * scale; x++) {
          if (light(x) < light(x - 1) - 9 && light(x) < light(x + scale) - 9) lines.push(x / scale);
        }
        return lines;
      });
    },
    [image, ys, left, right] as const
  );
}

/** What is drawn over and between the columns: the same in both packages. */
export function testColumns({ open, allDayRow }: ColumnsPage) {
  for (const [name, width, scrolled] of [
    ["", 900, 0],
    [", scrolled sideways too", 480, 37],
  ] as const) {
    test(`runs the lines of the columns through the headings, the all-day row and the timeline${name}`, async ({
      page,
    }) => {
      // the line of the current time is away from the midnight that is looked at
      await page.clock.setFixedTime(new Date(2024, 4, 15, 12, 40));
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      const row = page.locator(allDayRow);
      await expect(row).toBeVisible();
      const scroller = page.locator("[data-ww-scroll]");
      await scroller.evaluate((element, left) => element.scrollTo(left, 0), scrolled);

      const { x, y, width: rowWidth, height } = await boxOf(row);
      await expect(async () => {
        const [head, allDay, timeline] = await linesAt(
          page,
          // under the names, under the bars, and under the label of midnight
          [y - 4, y + height - 4, y + height + 30],
          x + 4,
          x + rowWidth - 4
        );
        // beside the times, and between the columns in sight
        expect(timeline?.length).toBeGreaterThanOrEqual(5);
        expect(allDay).toEqual(timeline);
        expect(head).toEqual(timeline);
      }).toPass({ timeout: 5000 });
    });
  }

  test("keeps the button to the hidden events off the text of the event under it", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await open(page);
    const scroller = page.locator("[data-ww-scroll]");
    const boris = page.getByRole("group", { name: /^Boris,/ });
    const planning = boris.locator("[data-key]", { hasText: "Planning" });
    await expect(planning).toBeAttached();

    // the event begins right at the top, those before it are above
    const top = (await boxOf(planning)).y - (await boxOf(scroller)).y;
    await scroller.evaluate((element, by) => element.scrollBy(0, by), top);
    const column = await boxOf(boris);
    const above = page.locator('button[data-direction="above"]');
    await expect(above).not.toHaveCount(0);
    const boxes = await Promise.all((await above.all()).map(boxOf));
    const button = boxes.find((box) => box.x >= column.x && box.x + box.width <= column.x + column.width);
    if (!button) throw new Error("No button over the column");

    const card = await boxOf(planning);
    expect(button.y).toBeLessThan(card.y + card.height);
    const textEnd = await planning.evaluate((element) => {
      const range = document.createRange();
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let end = 0;
      while (texts.nextNode()) {
        range.selectNodeContents(texts.currentNode);
        end = Math.max(end, range.getBoundingClientRect().right);
      }
      return end;
    });
    expect(textEnd).toBeGreaterThan(card.x);
    expect(button.x).toBeGreaterThanOrEqual(textEnd);
  });
}

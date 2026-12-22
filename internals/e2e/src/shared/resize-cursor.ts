import { expect, test, type Page } from "@playwright/test";

/** Events around Wednesday 15 May 2024: the React story and the DOM demo. */
interface ResizeCursorPage {
  open: (page: Page) => Promise<void>;
}

/** The edge goes by steps, or by days: between two of them the pointer is off it. */
export function testResizeCursor({ open }: ResizeCursorPage) {
  const cursorAt = (page: Page, x: number, y: number) =>
    page.evaluate(
      ([x, y]) => {
        const element = document.elementFromPoint(x, y);
        return element ? getComputedStyle(element).cursor : null;
      },
      [x, y] as const
    );

  /** Drags an edge of the event through `points`, given from it; the cursor at each. */
  const cursorsOf = async (page: Page, title: string, edge: "right" | "bottom", points: [number, number][]) => {
    const event = page.locator("[data-key]", { hasText: title }).last();
    // drawn anew once the calendar is measured
    await expect(event).toBeInViewport({ ratio: 1 });
    const box = await event.boundingBox();
    if (!box) throw new Error("The event is not visible");
    const x = edge === "right" ? box.x + box.width - 3 : box.x + 30;
    const y = edge === "bottom" ? box.y + box.height - 3 : box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    const cursors: (string | null)[] = [];
    for (const [right, down] of points) {
      await page.mouse.move(x + right, y + down, { steps: 4 });
      cursors.push(await cursorAt(page, x + right, y + down));
    }
    await page.mouse.up();
    await expect(page.locator("html")).not.toHaveClass(/ww-cursor-/);
    return cursors;
  };

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.clock.setFixedTime(new Date(2024, 4, 15, 12, 40));
    await open(page);
  });

  test("keeps the cursor of a resize while the pointer is off the edge, on the timeline", async ({ page }) => {
    await page.getByRole("button", { name: "Week", exact: true }).click();
    // to the afternoon, with the event in the middle
    await page.locator("[data-ww-scroll]").evaluate((element) => element.scrollTo(0, element.scrollHeight / 2));
    // between two steps, in another day, beside the timeline
    const cursors = await cursorsOf(page, "Design review", "bottom", [
      [0, 7],
      [0, -20],
      [150, 10],
      [-300, 0],
    ]);
    expect(cursors).toEqual(Array(4).fill("ns-resize"));
  });

  test("keeps the cursor of a resize while the pointer is off the edge, in the month", async ({ page }) => {
    await page.getByRole("button", { name: "Month", exact: true }).click();
    // within the day, in the next one, over the toolbar
    const cursors = await cursorsOf(page, "Trip", "right", [
      [-40, 0],
      [100, 20],
      [0, -300],
    ]);
    expect(cursors).toEqual(Array(3).fill("ew-resize"));
  });
}

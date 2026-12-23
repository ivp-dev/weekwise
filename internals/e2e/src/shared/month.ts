import { expect, test, type Page } from "@playwright/test";

/** The month with the day view beside it: the number of a day is a button that opens it. */
interface MonthPage {
  open: (page: Page) => Promise<void>;
}

/** The same look of the month in both packages. */
export function testMonth({ open }: MonthPage) {
  test("has round buttons to the days, for numbers of one and two digits", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2024, 4, 15, 12, 40));
    await open(page);
    for (const name of [/\b1 May 2024/, /\b20 May 2024/]) {
      const number = page.getByRole("button", { name });
      const box = await number.boundingBox();
      if (!box) throw new Error("The number is not visible");
      expect(box.width).toBeCloseTo(box.height, 1);
      const radius = await number.evaluate((element) => parseFloat(getComputedStyle(element).borderRadius));
      expect(radius).toBeGreaterThanOrEqual(box.height / 2);
    }
  });
}

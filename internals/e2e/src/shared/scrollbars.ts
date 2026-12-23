import { expect, test, type Locator, type Page } from "@playwright/test";

/** The day of a clinic, split into its resources: the same in the React story and the DOM demo. */
interface ScrollbarsPage {
  open: (page: Page) => Promise<void>;
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

/**
 * Beside scrollbars that take room, as those of Windows, whatever the system of the test. In a file of
 * its own: a browser that does not hide them, as Playwright's does by default, has to be started anew.
 */
export function testScrollbars({ open }: ScrollbarsPage) {
  test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

  test("scrolls to the last column with the headings, and stays there as an event is changed", async ({ page }) => {
    await page.setViewportSize({ width: 480, height: 800 });
    await page.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync("::-webkit-scrollbar { width: 15px; height: 15px; background: #ccc }");
      document.adoptedStyleSheets.push(sheet);
    });
    await open(page);

    const scroller = page.locator("[data-ww-scroll]");
    const room = page.getByRole("group", { name: /^Room 2,/ });
    await expect(room).toBeVisible();
    const widthOf = () => scroller.evaluate((element: HTMLElement) => element.offsetWidth - element.clientWidth);
    expect(await widthOf()).toBeGreaterThanOrEqual(15);

    /** How far it is from its end, and the headings from their columns, once the scroll is over. */
    const settled = async () => {
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      );
      const left = await scroller.evaluate(
        ({ scrollLeft, scrollWidth, clientWidth }) => scrollWidth - clientWidth - scrollLeft
      );
      const gap = (await boxOf(page.locator("[title='Room 2']"))).x - (await boxOf(room)).x;
      return Math.max(Math.abs(left), Math.abs(gap));
    };
    // React measures the scrollbar in a transition
    await expect(async () => {
      await scroller.evaluate((element) => (element.scrollLeft = element.scrollWidth));
      expect(await settled()).toBeLessThan(2);
    }).toPass({ timeout: 5000 });

    const event = page.locator('[data-key][data-resource="room"]', { hasText: "Planning" });
    const { y } = await boxOf(event);
    await event.evaluate((element: HTMLElement) =>
      (element.querySelector<HTMLElement>("[data-ww-slot]") ?? element).focus({ preventScroll: true })
    );
    await page.keyboard.press("Alt+ArrowDown");
    await expect.poll(async () => (await boxOf(event)).y).toBeGreaterThan(y);
    expect(await settled()).toBeLessThan(2);
  });
}

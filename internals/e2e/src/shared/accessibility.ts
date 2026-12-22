import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Events of each kind, or columns of resources, around Wednesday 15 May 2024. */
type AccessibilityScene = "events" | "resources";

interface AccessibilityPage {
  open: (page: Page, scene: AccessibilityScene, theme: string) => Promise<void>;
  /** Rules the page around the calendar breaks, with the reason beside them. */
  disabledRules?: string[];
}

/** Of a whole page: the calendar is a part of one, and so are these demos. */
const PAGE_RULES = ["region", "landmark-one-main", "page-has-heading-one"];

/** Without a class it is Indigo, the calendar's own look. */
const THEMES = ["", "ww-theme-fjord", "ww-theme-paper", "ww-theme-midnight"];

/** The same rules in both packages, in every theme. */
export function testAccessibility({ open, disabledRules = [] }: AccessibilityPage) {
  // the markup and the colours are the same in every browser
  test.skip(({ browserName }) => browserName !== "chromium", "once is enough");

  const check = async (page: Page, what: string, onlyColors = false) => {
    // a colour on its way to another is of neither
    await page.addStyleTag({
      content: "*, ::before, ::after { transition: none !important; animation: none !important }",
    });
    const axe = new AxeBuilder({ page });
    if (onlyColors) axe.withRules(["color-contrast"]);
    else axe.disableRules([...PAGE_RULES, ...disabledRules]);
    const { violations } = await axe.analyze();
    const found = violations.flatMap(({ id, nodes }) =>
      nodes.map(({ target, failureSummary }) => `${id}: ${target.join(" ")}\n${failureSummary ?? ""}`)
    );
    expect.soft(found, what).toEqual([]);
  };

  const showView = async (page: Page, name: string) => {
    const tab = page.getByRole("button", { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-pressed", "true");
    // the look of the tab under the pointer is another
    await page.mouse.move(0, 0);
  };

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 760 });
    await page.clock.setFixedTime(new Date(2024, 4, 15, 12, 40));
  });

  for (const colorScheme of ["light", "dark"] as const) {
    for (const theme of THEMES) {
      test(`has no accessibility violations: ${theme || "the default theme"}, ${colorScheme}`, async ({ page }) => {
        // the markup is the same in every theme
        const onlyColors = theme !== "" || colorScheme === "dark";
        await page.emulateMedia({ colorScheme });
        await open(page, "events", theme);
        for (const view of ["Day", "Week", "Month", "Year", "Agenda"]) {
          await showView(page, view);
          await check(page, view, onlyColors);
        }
        await page.getByRole("button", { name: /^Choose date/ }).click();
        await expect(page.getByRole("dialog", { name: "Choose date" })).toBeVisible();
        await check(page, "the date picker", onlyColors);

        await open(page, "resources", theme);
        await check(page, "resources", onlyColors);

        await page.setViewportSize({ width: 390, height: 760 });
        await page.getByRole("button", { name: /^View:/ }).click();
        await expect(page.getByRole("listbox")).toBeVisible();
        await check(page, "a phone, the list of the views", onlyColors);
      });
    }
  }

  test("scrolls a timeline without events by the keyboard", async ({ page }) => {
    await open(page, "events", "");
    await showView(page, "Day");
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(page.locator("[data-key]")).toHaveCount(0);
    await check(page, "a day without events");
    const body = page.locator("[data-ww-scroll]");
    await body.focus();
    const top = await body.evaluate((element) => element.scrollTop);
    await page.keyboard.press("PageDown");
    await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(top);
  });
}

import { expect, test } from "@playwright/test";

test("scrolls a month taller than the calendar, and starts it at its top", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 500 });
  await page.goto("/");
  const scroller = page.locator("[data-ww-scroll]");
  // the week scrolled: its place is not the month's
  await scroller.evaluate((element) => element.scrollTo(0, 300));
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(page.locator(".ww-month")).toHaveJSProperty("scrollTop", 0);

  const names = page.locator(".ww-month__head");
  const lastWeek = page.locator(".ww-month__week").last();
  const before = await names.boundingBox();
  await expect(lastWeek).not.toBeInViewport();
  await names.hover();
  await page.mouse.wheel(0, 1000);
  await expect(lastWeek).toBeInViewport({ ratio: 1 });
  expect(await names.boundingBox()).toEqual(before);
});

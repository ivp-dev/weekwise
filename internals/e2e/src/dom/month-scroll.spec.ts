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

test("stops scrolling the month once a drag held by its edge is cancelled", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 500 });
  await page.goto("/");
  await page.getByRole("button", { name: "Month", exact: true }).click();
  const month = page.locator(".ww-month");
  const event = page.locator(".ww-month__event").first();
  await event.scrollIntoViewIfNeeded();
  // a press on an edge that never became a resize
  await event.locator(".ww-month__resize").first().click();

  const box = await month.boundingBox();
  if (!box) throw new Error("The month is not visible");
  await event.hover();
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + box.height - 60, { steps: 4 });
  await page.mouse.move(box.x + 300, box.y + box.height - 4, { steps: 4 });
  await expect.poll(() => month.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");

  // back at its top, it stays there
  await month.evaluate((element) => element.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await expect(month).toHaveJSProperty("scrollTop", 0);
  await page.mouse.up();
});

import { expect, test } from "@playwright/test";

test("scrolls a month taller than the calendar, under the names of its days", async ({ page }) => {
  await page.goto("/?story=calendar--scrollable");
  await page.getByRole("button", { name: "Month", exact: true }).click();
  const names = page.getByText("Mon", { exact: true });
  const lastDay = page.getByRole("button", { name: /9 June 2024/ });
  await expect(lastDay).not.toBeInViewport({ ratio: 1 });

  const before = await names.boundingBox();
  await names.hover();
  await page.mouse.wheel(0, 1000);
  await expect(lastDay).toBeInViewport({ ratio: 1 });
  expect(await names.boundingBox()).toEqual(before);
});

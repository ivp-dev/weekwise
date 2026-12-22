import { expect, test } from "@playwright/test";

import { testResources } from "../shared/resources";

const STORY = "/?mode=preview&story=calendar--resources";

testResources({
  open: async (page) => {
    await page.goto(STORY);
  },
  ghosts: "[aria-hidden=true]:has(> [class*=container])",
});

test("draws an event of several days in pieces by day, and as one bar in the week of its resource", async ({
  page,
}) => {
  await page.goto(STORY);
  await page.getByRole("button", { name: "Week", exact: true }).click();
  const holiday = page.locator("[data-all-day-row] [data-key]", { hasText: "Holiday" });
  await expect(holiday).toHaveCount(2);
  await page.getByLabel("The whole week of each").check();
  await expect(holiday).toHaveCount(1);
  await expect(holiday).toHaveCSS("grid-column-end", "span 2");
});

test("opens the day of a heading over the resources", async ({ page }) => {
  await page.goto(STORY);
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await page
    .getByRole("button", { name: /15 May 2024/ })
    .last()
    .click();
  await expect(page.getByRole("group", { name: /^Anna,/ })).toHaveCount(1);
});

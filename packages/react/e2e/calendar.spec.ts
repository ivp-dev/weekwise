import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function openStory(page: Page, story: string) {
  await page.goto(`/?story=${story}`);
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();
}

test("renders the week view with toolbar controls", async ({ page }) => {
  await openStory(page, "calendar--empty-week");

  await expect(page.getByRole("button", { name: "Previous" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Day", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Week", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Month", exact: true })).toBeVisible();
});

test("switches between day, week and month views", async ({ page }) => {
  await openStory(page, "calendar--empty-week");

  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.getByRole("button", { name: "Day", exact: true })).toHaveAttribute(
    "aria-selected",
    "true"
  );

  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(page.getByRole("button", { name: "Month", exact: true })).toHaveAttribute(
    "aria-selected",
    "true"
  );

  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByRole("button", { name: "Week", exact: true })).toHaveAttribute(
    "aria-selected",
    "true"
  );
});

test("renders events in the week view", async ({ page }) => {
  await openStory(page, "calendar--week");

  await expect(page.getByText("Morning standup")).toBeVisible();
  await expect(page.getByText("Design review")).toBeVisible();
  await expect(page.getByText("Client call")).toBeVisible();
});

test("navigates to the next week via the forward button", async ({ page }) => {
  await openStory(page, "calendar--empty-week");

  const heading = page.getByRole("button", { name: "Choose date" });
  const before = await heading.textContent();

  await page.getByRole("button", { name: "Next" }).click();

  await expect
    .poll(async () => (await heading.textContent()) !== before)
    .toBe(true);
});

test("opens the date navigator and picks a day", async ({ page }) => {
  await openStory(page, "calendar--week");

  await page.getByRole("button", { name: "Choose date" }).click();

  const dialog = page.getByRole("dialog", { name: "Choose date" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("May 2024")).toBeVisible();

  await dialog.getByRole("button", { name: "Next month" }).click();
  await expect(dialog.getByText("June 2024")).toBeVisible();

  await dialog.getByRole("button", { name: "15", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Choose date" })).toBeHidden();
});
test("drags an event in the week view", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));

  await openStory(page, "calendar--week");

  const lunch = page.getByText("Lunch", { exact: true });
  await lunch.scrollIntoViewIfNeeded();
  const box = (await lunch.boundingBox())!;

  await page.mouse.move(box.x + 10, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 5 });
  await page.mouse.move(box.x + 110, box.y + 60, { steps: 10 });

  // the drag overlay renders the event alongside the original
  await expect(lunch).toHaveCount(2);

  await page.mouse.up();

  await expect(lunch).toHaveCount(1);
  expect(errors).toEqual([]);
});

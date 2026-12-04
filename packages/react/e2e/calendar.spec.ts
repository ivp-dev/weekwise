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

test("resizes an event into a later day and moves it with all its days", async ({ page }) => {
  await openStory(page, "calendar--week");

  // "Design review" is on Tuesday 14 May 2024, 11:00–12:00
  const parts = page.locator("[draggable=true]", { hasText: "Design review" });
  await parts.scrollIntoViewIfNeeded();
  const box = (await parts.boundingBox())!;
  const viewport = (await page.locator("[data-day-index]").first().locator("xpath=..").boundingBox())!;
  const thursday = (await page.locator("[data-day-index='3']").boundingBox())!;
  // an hour is shorter in a compact calendar
  const hour = viewport.height / 24;

  // bottom edge from Tuesday into Thursday 09:00
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 20, { steps: 4 });
  await page.mouse.move(thursday.x + 40, viewport.y + 9 * hour, { steps: 10 });
  // while resizing, the event shows in every day it reaches
  await expect(page.locator("[aria-hidden=true]", { hasText: "Design review" })).toHaveCount(3);
  await page.mouse.up();

  await expect(parts).toHaveCount(3);
  const heights = async () =>
    Promise.all((await parts.all()).map(async (part) => Math.round((await part.boundingBox())!.height / hour)));
  // Tuesday 11:00–24:00, all of Wednesday, Thursday 00:00–09:00
  expect(await heights()).toEqual([13, 24, 9]);
  await expect(parts.nth(1)).toHaveAttribute("data-continues-before", "");

  // dragged by its Wednesday part one day right, it keeps its length
  const wednesday = (await parts.nth(1).boundingBox())!;
  const y = Math.max(viewport.y + 3 * hour, 200);
  await page.mouse.move(wednesday.x + 30, y);
  await page.mouse.down();
  await page.mouse.move(wednesday.x + 50, y + 15, { steps: 5 });
  await page.mouse.move(thursday.x + 30, y, { steps: 10 });
  await page.mouse.up();

  await expect(page.locator("[data-day-index='4'] [draggable=true]", { hasText: "Design review" })).toHaveCount(1);
  expect(await heights()).toEqual([13, 24, 9]);
});

test("draws a multi-day event as one bar in the month view and stretches it by its edge", async ({ page }) => {
  await openStory(page, "calendar--multi-day-events");
  await page.getByRole("button", { name: "Month", exact: true }).click();

  // "Conference" is Wednesday 15 – Friday 17 May 2024
  const bar = page.locator("[data-key='2']");
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveAttribute("style", /--ww-span: 3/);

  const saturday = page.locator("[data-day-index]").filter({ has: page.getByText("18", { exact: true }) });
  const from = await bar.locator("[data-edge='end']").boundingBox();
  const to = await saturday.boundingBox();
  if (!from || !to) throw new Error("No layout");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, from.y + from.height / 2, { steps: 10 });
  // a preview follows the edge while it is dragged
  await expect(page.locator("[aria-hidden=true][data-key='2']")).toHaveAttribute("style", /--ww-span: 4/);
  await page.mouse.up();

  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveAttribute("style", /--ww-span: 4/);
});

for (const [layout, width] of [["compact", 1280], ["narrow", 800]] as const) {
  test(`draws an hour-long event over an hour of the ${layout} grid`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openStory(page, "calendar--empty-week");

    const day = page.locator("[data-day-index='2']");
    await day.scrollIntoViewIfNeeded();
    const viewport = (await day.locator("xpath=..").boundingBox())!;
    const box = (await day.boundingBox())!;
    // an hour is shorter in a compact (44px) and a narrow (40px) calendar than 60 minutes of pixels
    const hour = viewport.height / 24;
    const x = box.x + box.width / 2;
    const y = Math.max(viewport.y + 10 * hour, box.y + hour);

    // from just below an hour's line to just above the next
    await page.mouse.move(x, y + 2);
    await page.mouse.down();
    await page.mouse.move(x, y + hour / 2, { steps: 5 });
    await page.mouse.move(x, y + hour - 2, { steps: 5 });
    await page.mouse.up();

    const created = page.locator("[draggable=true]", { hasText: "New event" });
    await expect(created).toHaveCount(1);
    const event = (await created.boundingBox())!;
    // starts on the hour it was drawn from, an hour long
    expect(Math.round(((event.y - y) / hour) * 60)).toBe(0);
    expect(Math.round((event.height / hour) * 60)).toBe(60);
  });
}

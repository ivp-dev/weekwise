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
  await expect(page.getByRole("button", { name: "Day", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(page.getByRole("button", { name: "Month", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByRole("button", { name: "Week", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("renders events in the week view", async ({ page }) => {
  await openStory(page, "calendar--week");

  await expect(page.getByText("Morning standup")).toBeVisible();
  await expect(page.getByText("Design review")).toBeVisible();
  await expect(page.getByText("Client call")).toBeVisible();
});

test("navigates to the next week via the forward button", async ({ page }) => {
  await openStory(page, "calendar--empty-week");

  const heading = page.getByRole("button", { name: /^Choose date/ });
  const before = await heading.textContent();

  await page.getByRole("button", { name: "Next" }).click();

  await expect.poll(async () => (await heading.textContent()) !== before).toBe(true);
});

test("opens the date navigator and picks a day", async ({ page }) => {
  await openStory(page, "calendar--week");

  await page.getByRole("button", { name: /^Choose date/ }).click();

  const dialog = page.getByRole("dialog", { name: "Choose date" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("May 2024")).toBeVisible();

  await dialog.getByRole("button", { name: "Next month" }).click();
  await expect(dialog.getByText("June 2024")).toBeVisible();

  await dialog.getByText("15", { exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Choose date" })).toBeHidden();
});

test("zooms the date picker out to the months and years and back in", async ({ page }) => {
  await openStory(page, "calendar--week");

  await page.getByRole("button", { name: /^Choose date/ }).click();
  const dialog = page.getByRole("dialog", { name: "Choose date" });

  await dialog.getByRole("button", { name: "May 2024, Choose month" }).click();
  await dialog.getByRole("button", { name: "2024, Choose year" }).click();
  await expect(dialog.getByText("2016 – 2027")).toBeVisible();

  await dialog.getByRole("button", { name: "2025", exact: true }).click();
  await dialog.getByRole("button", { name: "Feb 2025" }).click();
  await expect(dialog.getByText("February 2025")).toBeVisible();

  // Escape goes back towards the view's level, then closes
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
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
  const parts = page.locator("[data-drag-source]", { hasText: "Design review" });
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

  await expect(page.locator("[data-day-index='4'] [data-drag-source]", { hasText: "Design review" })).toHaveCount(1);
  expect(await heights()).toEqual([13, 24, 9]);
});

test("keeps a resized event in its day with allowAcrossMidnight false", async ({ page }) => {
  await openStory(page, "calendar--within-one-day");

  // "Design review" is on Tuesday 14 May 2024, 11:00–12:00
  const parts = page.locator("[data-drag-source]", { hasText: "Design review" });
  await parts.scrollIntoViewIfNeeded();
  const box = (await parts.boundingBox())!;
  const viewport = (await page.locator("[data-day-index]").first().locator("xpath=..").boundingBox())!;
  const thursday = (await page.locator("[data-day-index='3']").boundingBox())!;
  const hour = viewport.height / 24;

  // bottom edge from Tuesday into Thursday 09:00: it stops at Tuesday's midnight
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 20, { steps: 4 });
  await page.mouse.move(thursday.x + 40, viewport.y + 9 * hour, { steps: 10 });
  await expect(page.locator("[aria-hidden=true]", { hasText: "Design review" })).toHaveCount(1);
  await page.mouse.up();

  await expect(parts).toHaveCount(1);
  // Tuesday 11:00–24:00
  expect(Math.round((await parts.boundingBox())!.height / hour)).toBe(13);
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

for (const [layout, width] of [
  ["compact", 1280],
  ["narrow", 800],
] as const) {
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

    const created = page.locator("[data-drag-source]", { hasText: "New event" });
    await expect(created).toHaveCount(1);
    const event = (await created.boundingBox())!;
    // starts on the hour it was drawn from, an hour long
    expect(Math.round(((event.y - y) / hour) * 60)).toBe(0);
    expect(Math.round((event.height / hour) * 60)).toBe(60);
  });
}

for (const [layout, width] of [
  ["compact", 1280],
  ["narrow", 800],
] as const) {
  test(`puts the now line at the current time of the ${layout} grid, its label inside the time column`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date(2024, 4, 15, 13, 9));
    await page.setViewportSize({ width, height: 900 });
    await openStory(page, "calendar--today");

    const line = page.locator("[data-now]");
    await expect(line).toHaveAttribute("data-now", "13:09");
    const day = page.locator("[data-day-index]").first();
    const viewport = (await day.locator("xpath=..").boundingBox())!;
    const hour = viewport.height / 24;

    // the line at 13:09: not at 789px, as if a minute were a pixel
    const top = (await line.boundingBox())!.y;
    expect(Math.round(((top - viewport.y) / hour) * 60)).toBe(13 * 60 + 9);

    // its label no wider than the time column
    const label = await line.evaluate((el) => {
      const style = getComputedStyle(el, "::before");
      return { left: parseFloat(style.left), width: parseFloat(style.width) };
    });
    const column = (await day.boundingBox())!.x - viewport.x;
    expect(label.left + label.width).toBeLessThanOrEqual(column);
  });
}

test("moves the now line with the time zone at once", async ({ page }) => {
  // 12:00 in Berlin, 19:00 in Tokyo: the same day, so the line stays in the same column
  await page.clock.setFixedTime(new Date("2024-05-15T10:00:00Z"));
  await openStory(page, "temporal--time-zones");

  const line = page.locator("[data-now]");
  await expect(line).toHaveAttribute("data-now", /^(12:00|12:00\sPM)$/);

  await page.getByLabel("Time zone").selectOption("Asia/Tokyo");
  // not at the next minute
  await expect(line).toHaveAttribute("data-now", /^(19:00|7:00\sPM)$/, { timeout: 2000 });
});

test("moves today's column with the time zone", async ({ page }) => {
  // 22:00 on Wednesday 15 May in Berlin, already 05:00 on Thursday 16 May in Tokyo
  await page.clock.setFixedTime(new Date("2024-05-15T20:00:00Z"));
  await openStory(page, "temporal--time-zones");

  const line = page.locator("[data-now]");
  const today = page.locator("[data-day-index][data-is-today]");
  await expect(line).toHaveAttribute("data-now", /^(22:00|10:00\sPM)$/);
  const berlinDay = await today.getAttribute("data-day-index");

  await page.getByLabel("Time zone").selectOption("Asia/Tokyo");

  await expect(line).toHaveAttribute("data-now", /^(05:00|5:00\sAM)$/);
  await expect(today).toHaveAttribute("data-day-index", String(Number(berlinDay) + 1));
});

test("lets a read-only calendar's cards be clicked in every view, but not dragged", async ({ page }) => {
  await openStory(page, "calendar--read-only");

  // the week: the delete button of the page's card works, the card stays where it is
  const lunch = page.getByText("Lunch", { exact: true });
  await lunch.scrollIntoViewIfNeeded();
  const box = (await lunch.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 5);
  await page.mouse.down();
  // up: below the window's edge the browser scrolls the page to select its text
  await page.mouse.move(box.x + 110, box.y - 60, { steps: 10 });
  // no drag overlay: the event is not drawn twice
  await expect(lunch).toHaveCount(1);
  await page.mouse.up();
  expect(await lunch.boundingBox()).toEqual(box);

  await page.getByRole("button", { name: "Delete Lunch", exact: true }).click();
  await expect(lunch).toHaveCount(0);

  // the month too
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await page.getByRole("button", { name: "Delete Design review", exact: true }).first().click();
  await expect(page.getByText("Design review", { exact: true })).toHaveCount(0);
});

test('keeps an event across midnight dragged in the month where it was, with no "+N more" there', async ({ page }) => {
  await openStory(page, "calendar--multi-day-events");
  await page.getByRole("button", { name: "Month", exact: true }).click();

  // Night shift, Monday 20:00 to Tuesday 06:00, dragged by its Monday a day on
  const bar = page.locator("[data-drag-source][data-key]").filter({ hasText: "Night shift" }).first();
  const box = (await bar.boundingBox())!;
  const day = (name: string) =>
    page
      .locator("[data-day-index]")
      .filter({ has: page.getByRole("button", { name }) })
      .boundingBox();
  const monday = (await day("13 May 2024"))!;
  const tuesday = (await day("14 May 2024"))!;
  const x = Math.max(box.x, monday.x) + 8;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y, { steps: 3 });
  await page.mouse.move(x + tuesday.x - monday.x, y, { steps: 10 });

  // the moved event is drawn on Tuesday and Wednesday: Monday has nothing more
  const more = page.locator('[class*="root__more"]');
  await expect(more.first()).toBeVisible();
  const columns = await more.evaluateAll((labels) =>
    labels.map((label) => (label as HTMLElement).style.getPropertyValue("--ww-column"))
  );
  expect(columns).not.toContain("1");
  // and the event stays where it was, dimmed, though the drop takes the lane on Tuesday
  const source = page.locator('[data-drag-source][data-key="1"]');
  await expect(source).toBeVisible();
  await expect(source).toHaveCSS("opacity", "0.5");
  await page.mouse.up();
});

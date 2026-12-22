import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

test("moves an event by the keyboard, in view and focused all the way", async ({ page }) => {
  await page.goto("/?story=calendar--week");
  const source = page.locator("[data-key]", { hasText: "Morning standup" });
  const card = source.locator("[role=button]");
  await card.focus();
  for (let step = 0; step < 48; step++) await page.keyboard.press("Alt+ArrowDown");
  await expect(card).toBeFocused();
  await expect(source).toBeInViewport({ ratio: 1 });
  await expect(page.locator("[aria-live=polite]").last()).toHaveText(/\d - .*\d/);

  // the calendar follows it into the next week
  for (let day = 0; day < 7; day++) await page.keyboard.press("Alt+ArrowRight");
  await expect(card).toBeFocused();
  await expect(source).toBeInViewport({ ratio: 1 });
});

test("shows the focus ring on every part of an event across midnight", async ({ page }) => {
  await page.goto("/?story=calendar--multi-day-events");
  const parts = page.locator("[data-key]", { hasText: "Night shift" });
  await expect(parts).toHaveCount(2);
  const rings = () =>
    parts
      .locator("> [role=button]")
      .evaluateAll((cards) => cards.map((card) => getComputedStyle(card, "::after").boxShadow));
  expect(await rings()).toEqual(["none", "none"]);
  // focused by the pointer, it shows its ring once it is moved by the keyboard
  await parts.first().click({ position: { x: 20, y: 40 } });
  await page.keyboard.press("Alt+ArrowUp");
  await expect.poll(async () => (await rings()).filter((ring) => ring.includes("inset"))).toHaveLength(2);
});

test("goes to the events by one Tab, and between them by the arrows", async ({ page }) => {
  await page.goto("/?story=calendar--week");
  const focused = () =>
    page.evaluate(() => document.activeElement?.closest<HTMLElement>("[data-key]")?.dataset.key ?? null);
  const stops = page.locator('[data-ww-slot][tabindex="0"]');
  await expect(stops).toHaveCount(1);
  await stops.focus();
  const first = await focused();
  await page.keyboard.press("ArrowRight");
  const second = await focused();
  expect(second).not.toBeNull();
  expect(second).not.toBe(first);
  await expect(page.locator("[data-ww-slot]:focus")).toBeInViewport();
  // away and back, by no button of the other events: to the event left
  await page.keyboard.press("Shift+Tab");
  expect(await focused()).toBeNull();
  await page.keyboard.press("Tab");
  expect(await focused()).toBe(second);
});

test("goes through the date picker by Tab as if it stood after its button", async ({ page }) => {
  await page.goto("/?story=calendar--week");
  const toggle = page.getByRole("button", { name: /^Choose date/ });
  const dialog = page.getByRole("dialog");
  await toggle.focus();
  await page.keyboard.press("Tab");
  const after = await page.evaluateHandle(() => document.activeElement);

  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  // the previous, title and next buttons, and the grid
  for (let stop = 0; stop < 4; stop++) {
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Tab");
  await expect(dialog).toBeHidden();
  expect(await after.evaluate((element) => element === document.activeElement)).toBe(true);
});

test("leaves the events lying on a focused event across midnight in sight, and goes on to them", async ({ page }) => {
  await page.goto("/?story=calendar--multi-day-events");
  const conference = page.locator("[data-key]", { hasText: "Conference" });
  const retro = page.locator("[data-key]", { hasText: "Retro" });
  await conference.first().locator("[role=button]").focus();
  await expect(conference.last()).toHaveAttribute("data-focused", "");
  await retro.scrollIntoViewIfNeeded();
  // the event at its middle is the one lying there
  const isOnTop = await retro.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  expect(isOnTop).toBe(true);
  await page.keyboard.press("ArrowDown");
  await expect(retro.locator("[role=button]")).toBeFocused();
  // back by the days: to the conference, then to the standup before it
  await page.keyboard.press("ArrowLeft");
  await expect(conference.locator("[role=button]:focus")).toHaveCount(1);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("[data-key]", { hasText: "Standup" }).locator("[role=button]")).toBeFocused();
});

test("keeps the focus among the events when the focused one is deleted", async ({ page }) => {
  await page.goto("/?story=calendar--week");
  const cards = page.locator("[data-ww-slot]");
  await page.locator('[data-ww-slot][tabindex="0"]').focus();
  await page.keyboard.press("ArrowRight");
  const count = await cards.count();
  for (let deleted = 1; deleted <= 2; deleted++) {
    await page.keyboard.press("Delete");
    await expect(cards).toHaveCount(count - deleted);
    await expect(page.locator("[data-ww-slot]:focus-visible")).toHaveCount(1);
    await expect(page.locator("[data-focused]")).not.toHaveCount(0);
  }
});

test("takes no focus when an event is deleted by its button, unless the event had the ring", async ({ page }) => {
  await page.goto("/?story=calendar--week");
  const deleteByButton = async (title: string) => {
    const card = page.locator("[data-key]", { hasText: title });
    await card.getByRole("button", { name: /^Delete/ }).click();
    await expect(card).toHaveCount(0);
  };
  const focused = page.locator("[data-ww-slot]:focus");
  await deleteByButton("Morning standup");
  await expect(focused).toHaveCount(0);

  // the ring on the event itself: it goes on to the closest one
  await page.locator('[data-ww-slot][tabindex="0"]').focus();
  await page.keyboard.press("ArrowRight");
  const title = await focused.locator("button").getAttribute("aria-label");
  await expect(page.locator("[data-ww-slot]:focus-visible")).toHaveCount(1);
  await deleteByButton((title ?? "").replace("Delete ", ""));
  await expect(page.locator("[data-ww-slot]:focus-visible")).toHaveCount(1);
});

test("goes to each all-day event once, though they lie over the same days", async ({ page }) => {
  await page.goto("/?story=calendar--all-day");
  await page.locator("[data-all-day-row] [data-ww-slot]", { hasText: "Conference" }).focus();
  const path: (string | undefined)[] = [];
  for (let step = 0; step < 8; step++) {
    path.push(await page.evaluate(() => document.activeElement?.closest<HTMLElement>("[data-key]")?.dataset.key));
    await page.keyboard.press("ArrowRight");
  }
  // the last one keeps the focus
  const visited = path.filter((key, idx) => key !== path[idx - 1]);
  expect(visited.length).toBeGreaterThan(3);
  expect(new Set(visited).size).toBe(visited.length);
  // and none of them is on the timeline
  await expect(page.locator("[data-all-day-row] [data-ww-slot]:focus")).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("[data-all-day-row] [data-ww-slot]:focus")).toHaveCount(0);
});

test("draws the same focus ring on every element, also on a bar under the pointer", async ({ page }) => {
  await page.goto("/?story=calendar--all-day");
  const ringOf = (locator: Locator) =>
    locator.evaluate((element) => {
      // over an event's card, else the element's own
      const over = getComputedStyle(element, "::after").boxShadow;
      return over && over !== "none" ? over : getComputedStyle(element).boxShadow;
    });
  const today = page.getByRole("button", { name: "Today", exact: true });
  await today.focus();
  // the browser takes the focus for the keyboard's
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await today.focus();
  const ring = await ringOf(today);
  expect(ring).toContain("inset");

  const bar = page.locator("[data-ww-slot]:visible", { hasText: "Code freeze" }).first();
  await bar.focus();
  expect(await ringOf(bar)).toBe(ring);

  const month = page.getByText("Month", { exact: true }).first();
  await month.focus();
  expect(await ringOf(month)).toBe(ring);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-all-day-row]")).toHaveCount(0);
  await bar.focus();
  await bar.hover();
  expect(await ringOf(bar)).toBe(ring);
});

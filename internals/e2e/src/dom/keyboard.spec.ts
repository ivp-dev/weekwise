import { expect, test } from "@playwright/test";

test("moves an event by the keyboard, in view and focused all the way", async ({ page }) => {
  await page.goto("/");
  const event = page.locator(".ww-event", { hasText: "Standup" });
  await event.focus();
  // 09:00 to 21:00: past the bottom of the timeline
  for (let step = 0; step < 48; step++) await page.keyboard.press("Alt+ArrowDown");
  await expect(event).toBeFocused();
  await expect(event).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".ww-calendar__announcer")).toHaveText(/21:00 - 21:30/);

  // the calendar follows it into the next week
  for (let day = 0; day < 7; day++) await page.keyboard.press("Alt+ArrowRight");
  await expect(event).toBeFocused();
  await expect(event).toBeInViewport({ ratio: 1 });
});

test("shows the focus ring on every part of an event across midnight", async ({ page }) => {
  await page.goto("/?night");
  const parts = page.locator(".ww-event", { hasText: "Night deploy" });
  // focused by the pointer, it shows its ring once it is moved by the keyboard
  await parts.first().click({ position: { x: 20, y: 40 } });
  await page.keyboard.press("Alt+ArrowUp");
  const rings = () => parts.evaluateAll((cards) => cards.map((card) => getComputedStyle(card, "::after").boxShadow));
  await expect.poll(async () => (await rings()).every((ring) => ring.includes("inset"))).toBe(true);
});

test("goes to the events by one Tab, and between them by the arrows", async ({ page }) => {
  await page.goto("/");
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
  await page.goto("/");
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

test("keeps the focus among the events when the focused one is deleted", async ({ page }) => {
  await page.goto("/");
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

test("shows the ring on the timeline where the browser gives it the focus", async ({ page }) => {
  await page.goto("/?allDay");
  await expect(page.locator(".ww-allday__event").first()).toBeVisible();
  // Chromium does with no Tab stop in it: here it is on an all-day event
  await page.locator(".ww-allday__event").first().focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".ww-dayweek__body")).toBeFocused();
  const ring = await page.locator(".ww-calendar__body").evaluate((body) => getComputedStyle(body, "::after").boxShadow);
  expect(ring).toContain("inset");
});

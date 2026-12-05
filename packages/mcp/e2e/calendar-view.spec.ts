import { expect, test, type Locator, type Page } from "@playwright/test";

// the view shows Berlin time wherever the viewer is
test.use({ timezoneId: "America/New_York" });

const messages = (page: Page) => page.evaluate(() => (window as unknown as { __messages: string[] }).__messages);

/** Height of an hour: it depends on the calendar's width. The planning meeting lasts two hours. */
async function hourHeight(page: Page) {
  const box = await page.frameLocator("iframe").locator(".ww-event", { hasText: "Planning" }).boundingBox();
  if (!box) throw new Error("The planning meeting is not visible.");
  return box.height / 2;
}

/** Drags an event's middle by `dy` pixels. */
async function drag(page: Page, event: Locator, dy: number) {
  await event.scrollIntoViewIfNeeded();
  const box = await event.boundingBox();
  if (!box) throw new Error("The event is not visible.");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 5 });
  await page.mouse.move(x, y + dy, { steps: 5 });
  await page.mouse.up();
}

test("shows busy time and proposals, with the first proposal selected", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await expect(view.getByRole("heading", { name: "Design review with Anna" })).toBeVisible();
  await expect(view.locator(".ww-event.wwa-busy", { hasText: "Planning" })).toHaveCount(1);
  await expect(view.locator(".ww-event.wwa-candidate")).toHaveCount(2);
  await expect(view.locator(".ww-event.wwa-selected")).toHaveCount(1);
  await expect(view.locator(".wwa-choice")).toHaveText("08/12/2026, 14:00 - 15:00");
});

test("sends the moved proposal to the chat in the calendar's zone", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await drag(page, view.locator(".ww-event.wwa-selected"), await hourHeight(page));
  await expect(view.locator(".wwa-choice")).toHaveText("08/12/2026, 15:00 - 16:00");

  await view.getByRole("button", { name: "Confirm" }).click();
  await expect(view.getByRole("button", { name: "Sent" })).toBeDisabled();
  await expect(page.locator(".bubble--user")).toHaveCount(1);
  expect(await messages(page)).toEqual([
    "I choose 08/12/2026, 15:00 - 16:00 (2026-12-08T15:00:00+01:00 – 2026-12-08T16:00:00+01:00, Europe/Berlin).",
  ]);
});

test("keeps busy time in place and warns when the choice overlaps it", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  const planning = view.locator(".ww-event.wwa-busy", { hasText: "Planning" });
  const hour = await hourHeight(page);
  // its place in the day column, which scrolling does not change
  const top = () => planning.evaluate((element) => (element as HTMLElement).offsetTop);
  const before = await top();
  await drag(page, planning, 2 * hour);
  expect(await top()).toBe(before);

  // 14:00 → 11:00, over the planning meeting
  await drag(page, view.locator(".ww-event.wwa-selected"), -3 * hour);
  await expect(view.locator(".wwa-choice")).toContainText("11:00 - 12:00");
  await expect(view.locator(".wwa-warning")).toHaveText(" · overlaps Planning");
});

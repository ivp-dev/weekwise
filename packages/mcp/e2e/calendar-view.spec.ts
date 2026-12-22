import { expect, test, type Locator, type Page } from "@playwright/test";

// the view shows Berlin time wherever the viewer is
test.use({ timezoneId: "America/New_York" });

// the host's events are on 8–9 December 2026, and the view locks past days and the past hours
// of today: the clock stays before them, so the tests pass on any day
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-07T09:00:00Z"));
});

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
  await expect(view.locator(".ww-event .wwa-busy", { hasText: "Planning" })).toHaveCount(1);
  await expect(view.locator(".ww-event .wwa-candidate")).toHaveCount(2);
  await expect(view.locator(".ww-event .wwa-selected")).toHaveCount(1);
  await expect(view.locator(".wwa-choice")).toHaveText("Tue 8 December · 14:00–15:00 · 1 hr");
  // busy time shows its time first, then what it is
  await expect(view.locator(".ww-event .wwa-busy", { hasText: "Planning" })).toContainText(
    /\d{2}:\d{2}–\d{2}:\d{2}Planning/
  );
});

test("sends the moved proposal to the chat in the calendar's zone", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await drag(page, view.locator(".ww-event .wwa-selected"), await hourHeight(page));
  await expect(view.locator(".wwa-choice")).toHaveText("Tue 8 December · 15:00–16:00 · 1 hr");

  await view.getByRole("button", { name: "Confirm" }).click();
  await expect(view.getByRole("button", { name: "Chosen" })).toBeDisabled();
  await expect(page.locator(".bubble--user")).toHaveCount(1);
  expect(await messages(page)).toEqual([
    "I choose 08/12/2026, 15:00 - 16:00 (2026-12-08T15:00:00+01:00 – 2026-12-08T16:00:00+01:00, Europe/Berlin).",
  ]);
});

test("keeps busy time in place and warns when the choice overlaps it", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  const planning = view.locator(".ww-event .wwa-busy", { hasText: "Planning" });
  const hour = await hourHeight(page);
  // its place in the day column, which scrolling does not change
  const top = () => planning.evaluate((element) => (element as HTMLElement).offsetTop);
  const before = await top();
  await drag(page, planning, 2 * hour);
  expect(await top()).toBe(before);

  // 14:00 → 11:00, over the planning meeting
  await drag(page, view.locator(".ww-event .wwa-selected"), -3 * hour);
  await expect(view.locator(".wwa-choice")).toContainText("11:00–12:00");
  await expect(view.locator(".wwa-warning")).toHaveText(" · overlaps Planning");
});

test("speaks the language the model asked for and follows the host's theme", async ({ page }) => {
  await page.goto("/?theme=dark&locale=ru");
  const view = page.frameLocator("iframe");
  await expect(view.getByRole("button", { name: "Подтвердить" })).toBeVisible();
  await expect(view.locator(".ww-event .wwa-selected")).toContainText("14:00–15:00");
  await expect(view.locator("html")).toHaveAttribute("data-theme", "dark");
  // a busy whole day is in the row above the hours, labelled in the language asked for
  await expect(view.locator(".ww-allday__label")).toHaveText("Весь день");
  await expect(view.locator(".ww-allday__event .wwa-busy")).toHaveText("Offsite");
  await view.getByRole("button", { name: "Подтвердить" }).click();
  await expect(view.getByRole("button", { name: "Выбрано" })).toBeDisabled();
  expect(await messages(page)).toEqual([
    "Выбираю 08.12.2026, 14:00 - 15:00 (2026-12-08T14:00:00+01:00 – 2026-12-08T15:00:00+01:00, Europe/Berlin).",
  ]);
});

test("shows a busy whole day above the hours and keeps it there", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  const offsite = view.locator(".ww-allday__event:has(.wwa-busy)", { hasText: "Offsite" });
  await expect(offsite).toBeVisible();
  await expect(view.locator(".ww-dayweek__drawer .ww-event", { hasText: "Offsite" })).toHaveCount(0);

  // the user's calendar is not theirs to move here: dragged along the row, it stays
  const box = await offsite.boundingBox();
  if (!box) throw new Error("The offsite is not visible.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2, { steps: 3 });
  await page.mouse.move(box.x - box.width / 2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(offsite).toHaveCSS("grid-column-start", "5");
});

test("disables the days off", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  // Monday–Friday in the fixture: Saturday and Sunday are off
  await expect(view.locator(".ww-dayweek__drawer[data-disabled]")).toHaveCount(2);
});

test("sums up each month day and opens a clicked day in the week", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await view.getByRole("button", { name: "Month" }).click();
  await expect(view.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
  await expect(view.locator(".wwa-hint")).toContainText("Click a day");

  // a day is a button named by its date, with onDayClick
  const day = (n: number) => view.getByRole("button", { name: `${n} December 2026`, exact: true });
  // no event bars: how many times are proposed, the chosen one, and when the user is busy
  await expect(view.locator(".ww-month__event")).toHaveCount(0);
  await expect(day(8)).toContainText("1 option");
  await expect(day(8)).toContainText("chosen 14:00");
  await expect(day(9)).toContainText("busy 12:00–13:00");
  await expect(day(10)).toContainText("busy all day");

  // the 17th: a Thursday, the week after the proposals
  await day(17).click();
  await expect(view.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
  await expect(view.locator(".ww-toolbar")).toContainText("14");
  await expect(view.locator(".ww-event .wwa-candidate")).toHaveCount(0);
  await expect(view.locator(".wwa-hint")).toContainText("Drag, resize");
});

test("lays a proposal starting later on the chosen time, opaque in the dark theme too", async ({ page }) => {
  await page.goto("/?theme=dark");
  const view = page.frameLocator("iframe");
  const hour = await hourHeight(page);
  const wednesday = view.locator(".ww-event .wwa-candidate", { hasText: "15:00–16:00" });
  await wednesday.scrollIntoViewIfNeeded();
  const box = await wednesday.boundingBox();
  if (!box) throw new Error("The Wednesday proposal is not visible.");

  // draw 14:30–15:30 on Wednesday, half over the proposal
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y - hour / 2);
  await page.mouse.down();
  await page.mouse.move(x, box.y, { steps: 5 });
  // a little short of 15:30: the end snaps to the step the pointer is in
  await page.mouse.move(x, box.y + hour / 2 - 4, { steps: 5 });
  await page.mouse.up();
  await expect(view.locator(".wwa-choice")).toContainText("14:30–15:30");

  // both stay: the proposal, starting half an hour later, lies on the chosen time, moved right
  await expect(wednesday).toHaveCount(1);
  const chosen = await view.locator(".ww-event .wwa-selected").boundingBox();
  const proposal = await wednesday.boundingBox();
  expect(proposal && chosen && proposal.x).toBeGreaterThan(chosen?.x ?? 0);
  // no see-through background: the chosen time's text does not show through it
  const background = await wednesday.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background).not.toMatch(/rgba|\/ 0?\.\d/);
});

test("marks the days with proposals in the year and opens a clicked day in the week", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await view.getByRole("button", { name: "Year" }).click();
  await expect(view.locator(".wwa-hint")).toContainText("Click a day");

  const day = (n: number) => view.getByRole("button", { name: `${n} December 2026`, exact: true });
  // scrolled to December, the month of the chosen time
  await expect(view.locator(".ww-year__month", { hasText: "December" })).toBeInViewport();
  // the chosen time's day has a strong dot, another proposal's day a dot, a busy day none
  await expect(day(8).locator(".ww-year__dot--strong")).toHaveCount(1);
  await expect(day(9).locator(".ww-year__dot")).toHaveCount(1);
  await expect(day(9).locator(".ww-year__dot--strong")).toHaveCount(0);
  await expect(day(10).locator(".ww-year__dot")).toHaveCount(0);

  await day(9).click();
  await expect(view.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
  await expect(view.locator(".ww-event .wwa-candidate")).toHaveCount(2);
});

test("locks the calendar once the time is sent", async ({ page }) => {
  await page.goto("/");
  const view = page.frameLocator("iframe");
  await view.getByRole("button", { name: "Confirm" }).click();
  await expect(view.locator(".ww-calendar--disabled")).toHaveCount(1);
});

test("brings Temporal where the browser has none", async ({ page }) => {
  await page.goto("/?temporal=none");
  const view = page.frameLocator("iframe");
  // the built-in Temporal was removed before the view ran, and the view set the polyfill
  await expect(view.locator("html")).toHaveJSProperty("ownerDocument.defaultView.__noTemporal", true);
  await drag(page, view.locator(".ww-event .wwa-selected"), await hourHeight(page));
  await view.getByRole("button", { name: "Confirm" }).click();
  // the message reaches the host by postMessage: after the click, not with it
  await expect(page.locator(".bubble--user")).toHaveCount(1);
  expect(await messages(page)).toEqual([
    "I choose 08/12/2026, 15:00 - 16:00 (2026-12-08T15:00:00+01:00 – 2026-12-08T16:00:00+01:00, Europe/Berlin).",
  ]);
});

/** Drags from the middle of `from` to the middle of `to`, both in the view's frame. */
async function dragTo(page: Page, from: Locator, to: Locator) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error("An element is not visible.");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 5, a.y + a.height / 2, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

test("shows recurring busy time in every week, with its own times, and warns over an occurrence", async ({ page }) => {
  await page.goto("/?recurring");
  const view = page.frameLocator("iframe");
  const focus = view.locator(".ww-event .wwa-busy", { hasText: "Focus" });
  // every weekday but the cancelled Wednesday; its real time, though the hours start at 08:00
  await expect(focus).toHaveCount(4);
  await expect(focus.first()).toContainText("07:30–08:30Focus");
  await expect(view.locator(".ww-event .wwa-busy", { hasText: "1:1" })).toHaveCount(1);
  await expect(view.locator(".wwa-choice")).toContainText("Thu 17 December · 15:30–16:30 · 1 hr");
  await expect(view.locator(".wwa-warning")).toHaveText(" · overlaps 1:1");

  // the week after: the Wednesday is back
  await view.getByRole("button", { name: "Next" }).click();
  await expect(focus).toHaveCount(5);
  await expect(view.locator(".ww-event .wwa-busy", { hasText: "1:1" })).toHaveCount(1);
});

test("sums up the occurrences on each month day", async ({ page }) => {
  await page.goto("/?recurring");
  const view = page.frameLocator("iframe");
  await view.getByRole("button", { name: "Month" }).click();
  const day = (n: number) => view.getByRole("button", { name: `${n} December 2026`, exact: true });
  await expect(day(15)).toContainText("busy 07:30–08:30");
  await expect(day(16)).not.toContainText("busy");
  await expect(day(17)).toContainText("busy 07:30–08:30 +1");
  await expect(day(24)).toContainText("busy 07:30–08:30 +1");
  // before the series: nothing
  await expect(day(2)).not.toContainText("busy");
});

test.describe("picking days", () => {
  test("shows the proposed days above the hours and sends the moved days", async ({ page }) => {
    await page.goto("/?pick=days");
    const view = page.frameLocator("iframe");
    const proposals = view.locator(".ww-allday__event .wwa-candidate");
    await expect(proposals).toHaveCount(2);
    await expect(view.locator(".ww-dayweek__drawer .wwa-candidate")).toHaveCount(0);
    await expect(view.locator(".wwa-choice")).toContainText("Tue 8 December – Wed 9 December · 2 days");

    // the two days, grabbed by their Tuesday, dropped on Wednesday
    const chosen = view.locator(".ww-allday__event .wwa-selected");
    const wednesday = view.locator('.ww-allday__cell[data-index="2"]');
    const box = await chosen.boundingBox();
    const target = await wednesday.boundingBox();
    if (!box || !target) throw new Error("The proposal is not visible.");
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 30, box.y + box.height / 2, { steps: 3 });
    await page.mouse.move(target.x + 20, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(view.locator(".wwa-choice")).toContainText("Wed 9 December – Thu 10 December · 2 days");

    await view.getByRole("button", { name: "Confirm" }).click();
    await expect(view.getByRole("button", { name: "Chosen" })).toBeDisabled();
    expect(await messages(page)).toEqual([
      "I choose Wed 9 December – Thu 10 December (all day: 2026-12-09 – 2026-12-11, the end exclusive; 2 days, Europe/Berlin).",
    ]);
  });

  test("keeps proposed days off the hours", async ({ page }) => {
    await page.goto("/?pick=days");
    const view = page.frameLocator("iframe");
    const chosen = view.locator(".ww-allday__event .wwa-selected");
    await dragTo(page, chosen, view.locator('.ww-dayweek__drawer[data-index="1"]'));
    await expect(view.locator(".ww-dayweek__drawer .wwa-candidate")).toHaveCount(0);
    await expect(view.locator(".wwa-choice")).toContainText("Tue 8 December – Wed 9 December · 2 days");
  });

  test("picks days in the month: a double-clicked day is a day of one's own", async ({ page }) => {
    await page.goto("/?pick=days&view=month");
    const view = page.frameLocator("iframe");
    await expect(view.locator(".ww-month__event .wwa-candidate")).toHaveCount(2);
    await expect(view.locator(".ww-month__event .wwa-busy", { hasText: "Offsite" })).toBeVisible();

    const day = view.locator(".ww-month__day", { has: view.locator(".ww-month__day-number", { hasText: /^17$/ }) });
    await day.dblclick({ position: { x: 20, y: 60 } });
    await expect(view.locator(".wwa-choice")).toContainText("Thu 17 December · 1 day");
    await view.getByRole("button", { name: "Confirm" }).click();
    await expect(view.getByRole("button", { name: "Chosen" })).toBeDisabled();
    expect(await messages(page)).toEqual([
      "I choose Thu 17 December (all day: 2026-12-17 – 2026-12-18, the end exclusive; 1 day, Europe/Berlin).",
    ]);
  });
});

test.describe("several people", () => {
  test("shows them side by side, and a proposed time in the column of each", async ({ page }) => {
    await page.goto("/?people");
    const view = page.frameLocator("iframe");
    for (const name of ["Anna", "Ben", "Clara"]) await expect(view.getByText(name, { exact: true })).toBeVisible();
    // Anna's and Ben's; the standup is everyone's
    await expect(view.locator(".ww-event .wwa-busy", { hasText: "Planning" })).toHaveCount(2);
    await expect(view.locator(".ww-event .wwa-busy", { hasText: "09:00–09:30" })).toHaveCount(3);
    const chosen = view.locator(".ww-event .wwa-selected");
    await expect(chosen).toHaveCount(3);
    await expect(view.locator(".wwa-warning")).toHaveText(" · overlaps Client call (Ben)");

    // moved in one column, two hours earlier, it moves in each
    const planning = await view.locator(".ww-event", { hasText: "Planning" }).first().boundingBox();
    if (!planning) throw new Error("The planning meeting is not visible.");
    await drag(page, chosen.first(), -planning.height);
    await expect(view.locator(".wwa-choice")).toHaveText("Tue 8 December · 12:00–13:00 · 1 hr");
    await expect(chosen).toHaveCount(3);
  });

  test("tells who is busy on a month day", async ({ page }) => {
    await page.goto("/?people");
    const view = page.frameLocator("iframe");
    await view.getByRole("button", { name: "Month" }).click();
    const day = (n: number) => view.getByRole("button", { name: `${n} December 2026`, exact: true });
    await expect(day(8)).toContainText("busy: Anna, Ben, Clara");
    await expect(day(11)).toContainText("busy: Anna");
    await expect(day(11)).not.toContainText("Ben");
  });

  test("shows three days in a row without the weekend", async ({ page }) => {
    await page.goto("/?people&days");
    const view = page.frameLocator("iframe");
    await expect(view.getByRole("button", { name: "3 days" })).toHaveAttribute("aria-pressed", "true");
    await expect(view.locator(".ww-dayweek__drawer")).toHaveCount(3);
    await expect(view.locator(".ww-toolbar")).toContainText("10 – 14 Dec 2026");
    await expect(view.locator(".ww-event .wwa-busy")).toContainText("Review (Anna)");
  });
});

test.describe("nothing to pick", () => {
  test("shows the events from the hours asked for, and nothing to confirm", async ({ page }) => {
    await page.goto("/?pick=none");
    const view = page.frameLocator("iframe");
    await expect(view.getByRole("button", { name: "Confirm" })).toHaveCount(0);
    await expect(view.locator(".wwa-hint")).toHaveText("Europe/Berlin");
    await expect(view.locator(".ww-event", { hasText: "Standup" })).toBeInViewport();
    // before those hours, not left out
    await expect(view.locator(".ww-event", { hasText: "Run" })).toHaveCount(1);
    await expect(view.locator(".ww-event", { hasText: "Run" })).not.toBeInViewport();

    // the events stay where they are
    const planning = view.locator(".ww-event", { hasText: "Planning" });
    const before = await planning.boundingBox();
    await drag(page, planning, 60);
    expect(await planning.boundingBox()).toEqual(before);
  });

  test("lists the week, and opens a day of it", async ({ page }) => {
    await page.goto("/?pick=none&view=agenda");
    const view = page.frameLocator("iframe");
    await expect(view.locator(".ww-agenda__event")).toHaveCount(8);
    await expect(view.locator(".ww-agenda__event", { hasText: "Run" })).toContainText("06:30");
    await view.getByRole("button", { name: /^8 Tue/ }).click();
    await expect(view.getByRole("button", { name: "Day", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(view.locator(".ww-event", { hasText: "Standup" })).toBeInViewport();
  });
});

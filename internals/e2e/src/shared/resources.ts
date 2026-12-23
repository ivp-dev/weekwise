import { expect, test, type Locator, type Page } from "@playwright/test";

/** A calendar on a day with the events of a clinic: the same in the React story and the DOM demo. */
interface ResourcesPage {
  /** Opens its day view, split into Anna, Boris, Vera, Room 2 and the events of none. */
  open: (page: Page) => Promise<void>;
  /** The stand-ins of an event while it is dragged. */
  ghosts: string;
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not visible");
  return box;
}

const cards = (page: Page, title: string) => page.locator("[data-key]", { hasText: title });
const card = (page: Page, title: string, resource: string) =>
  page.locator(`[data-key][data-resource="${resource}"]`, { hasText: title });
/** The column of a resource, by the name it has for a screen reader. */
const column = (page: Page, name: string) => page.getByRole("group", { name: new RegExp(`^${name},`) });
const resourcesOf = (page: Page, title: string) =>
  cards(page, title).evaluateAll((all) => all.map((element) => (element as HTMLElement).dataset.resource));

/** How far it scrolls sideways: the widths tell more, where the browser of a test hides its scrollbars. */
const endOf = (scroller: Locator) =>
  scroller.evaluate((element) => {
    const { scrollLeft } = element;
    element.scrollLeft = element.scrollWidth;
    const end = element.scrollLeft;
    element.scrollLeft = scrollLeft;
    return end;
  });
/** Takes a card by its middle and holds it over the column `name`, `down` pixels below. */
async function dragTo(page: Page, from: Locator, name: string, down = 0) {
  const box = await boxOf(from);
  const target = await boxOf(column(page, name));
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 24, y + 3, { steps: 3 });
  await page.mouse.move(target.x + target.width / 2, y + down, { steps: 12 });
}

/** The same behaviour in both packages: moving, making and resizing events among resources. */
export function testResources({ open, ghosts }: ResourcesPage) {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1700 });
    await open(page);
    await expect(column(page, "Anna")).toBeVisible();
  });

  test("shows an event in the column of each of its resources", async ({ page }) => {
    expect(await resourcesOf(page, "Planning")).toEqual(["anna", "boris", "room"]);
    expect(await resourcesOf(page, "Check-up")).toEqual(["anna"]);
    await expect(column(page, "No resource").locator("[data-key]")).toHaveText(/Call back/);
  });

  test("moves an event to another resource, at the same time", async ({ page }) => {
    const before = await boxOf(card(page, "Check-up", "anna"));
    await dragTo(page, card(page, "Check-up", "anna"), "Vera");
    await page.mouse.up();
    await expect(card(page, "Check-up", "vera")).toBeVisible();
    expect(await resourcesOf(page, "Check-up")).toEqual(["vera"]);
    const after = await boxOf(card(page, "Check-up", "vera"));
    expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  });

  test("changes only the resource an event of several is dragged from, and the time of all", async ({ page }) => {
    const before = await boxOf(card(page, "Planning", "boris"));
    await dragTo(page, card(page, "Planning", "boris"), "Vera", before.height);
    // where it would be, in every column of its own
    await expect(page.locator(ghosts)).toHaveCount(3);
    await page.mouse.up();
    await expect(card(page, "Planning", "vera")).toBeVisible();
    expect(await resourcesOf(page, "Planning")).toEqual(["anna", "vera", "room"]);
    for (const resource of ["anna", "vera", "room"]) {
      const after = await boxOf(card(page, "Planning", resource));
      expect(Math.abs(after.y - before.y - before.height)).toBeLessThan(2);
    }
  });

  test("leaves the event as it was on Escape", async ({ page }) => {
    await dragTo(page, card(page, "Planning", "boris"), "Vera", 60);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator(ghosts)).toHaveCount(0);
    expect(await resourcesOf(page, "Planning")).toEqual(["anna", "boris", "room"]);
  });

  test("resizes an event in every column it is in", async ({ page }) => {
    const before = await boxOf(card(page, "Planning", "room"));
    await page.mouse.move(before.x + 40, before.y + before.height - 2);
    await page.mouse.down();
    await page.mouse.move(before.x + 40, before.y + before.height + 30, { steps: 5 });
    await page.mouse.move(before.x + 40, before.y + before.height * 2 - 2, { steps: 5 });
    await page.mouse.up();
    for (const resource of ["anna", "boris", "room"]) {
      await expect
        .poll(async () => Math.abs((await boxOf(card(page, "Planning", resource))).height - before.height * 2))
        .toBeLessThan(2);
    }
  });

  test("gives a resource to an event of none, whose column goes", async ({ page }) => {
    await dragTo(page, cards(page, "Call back"), "Anna");
    await page.mouse.up();
    await expect(card(page, "Call back", "anna")).toBeVisible();
    await expect(column(page, "No resource")).toHaveCount(0);
  });

  test("makes a new event of the column it is drawn in", async ({ page }) => {
    const box = await boxOf(column(page, "Boris"));
    const { y } = await boxOf(cards(page, "Massage"));
    await page.mouse.move(box.x + 40, y + 4);
    await page.mouse.down();
    await page.mouse.move(box.x + 40, y + 50, { steps: 8 });
    await page.mouse.up();
    expect(await resourcesOf(page, "New event")).toEqual(["boris"]);
  });

  test("moves an all-day event to another resource, and onto its timeline", async ({ page }) => {
    await dragTo(page, cards(page, "On duty"), "Boris");
    await page.mouse.up();
    await expect(card(page, "On duty", "boris")).toBeVisible();

    const hour = await boxOf(cards(page, "Massage"));
    const bar = await boxOf(cards(page, "On duty"));
    await dragTo(page, cards(page, "On duty"), "Room 2", hour.y - bar.y);
    await page.mouse.up();
    await expect(column(page, "Room 2").locator("[data-key]", { hasText: "On duty" })).toBeVisible();
    expect(await resourcesOf(page, "On duty")).toEqual(["room"]);
  });

  test("moves an event to the next resource by the keyboard, focused there", async ({ page }) => {
    const focused = () =>
      page.evaluate(() => document.activeElement?.closest<HTMLElement>("[data-key]")?.dataset.resource);
    /** Focuses the card itself: in React its content, in the DOM the whole of it. */
    const focus = (target: Locator) =>
      target.evaluate((element) => {
        const inner = element.querySelector<HTMLElement>("[data-ww-slot]");
        (inner ?? (element as HTMLElement)).focus();
      });

    await focus(card(page, "Check-up", "anna"));
    await page.keyboard.press("Alt+ArrowRight");
    await expect.poll(() => resourcesOf(page, "Check-up")).toEqual(["boris"]);
    await expect.poll(focused).toBe("boris");
    await expect(page.locator("[aria-live=polite]").last()).toHaveText(/^Boris, .*09:00/);

    // over Boris, who has it as well
    await focus(card(page, "Planning", "anna"));
    await page.keyboard.press("Alt+ArrowRight");
    await expect.poll(() => resourcesOf(page, "Planning")).toEqual(["boris", "vera", "room"]);
    await expect.poll(focused).toBe("vera");
  });

  test("scrolls the columns sideways on a phone, the headings with them and the times in place", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page);
    const scroller = page.locator("[data-ww-scroll]");
    const heading = page.locator("[title='Room 2']");
    const time = page.locator("time", { hasText: "09:00" });
    const before = await boxOf(time);
    await scroller.evaluate((element) => (element.scrollLeft = 100));
    await expect
      .poll(async () => {
        const [title, room] = [await boxOf(heading), await boxOf(column(page, "Room 2"))];
        return Math.abs(title.x - room.x);
      })
      .toBeLessThan(3);
    expect(Math.abs((await boxOf(time)).x - before.x)).toBeLessThan(1);
    expect(await scroller.evaluate((element) => element.scrollLeft)).toBe(100);
  });

  test("scrolls sideways under an event held by the edge", async ({ page }) => {
    await page.setViewportSize({ width: 480, height: 1700 });
    await open(page);
    const scroller = page.locator("[data-ww-scroll]");
    const { x, width } = await boxOf(scroller);
    const end = await endOf(scroller);
    expect(end).toBeGreaterThan(20);
    const box = await boxOf(card(page, "Check-up", "anna"));
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(x + width - 4, box.y + 20, { steps: 12 });
    await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).toBeGreaterThan(end - 2);
    await page.mouse.up();
    await expect.poll(() => resourcesOf(page, "Check-up")).toEqual([""]);
  });
}

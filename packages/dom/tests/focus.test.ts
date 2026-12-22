import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, type CalendarInstance, type CalendarOptions } from "../src";

type Item = { id: string; start: Date; end: Date; allDay?: boolean };

const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const ITEMS: Item[] = [
  { id: "late", start: at(14, 15), end: at(14, 16) },
  { id: "early", start: at(14, 9), end: at(14, 10) },
  { id: "next", start: at(16, 9), end: at(16, 10) },
  { id: "offsite", start: at(14), end: at(15), allDay: true },
];

let container: HTMLElement;
let calendar: CalendarInstance<Item>;

function mount(options: Partial<CalendarOptions<Item>> = {}) {
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    items: ITEMS,
    viewValue: at(15),
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => item,
    eventAllDayResolver: (item) => item.allDay ?? false,
    ...options,
  });
}

const cards = () => [...container.querySelectorAll<HTMLElement>("[data-key]")];
const stops = () => cards().flatMap((card) => (card.tabIndex === 0 ? [card.dataset.key] : []));
const focusedKey = () => (document.activeElement as HTMLElement).dataset.key;
function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  document.activeElement?.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
});
afterEach(() => {
  calendar.destroy();
  container.remove();
});

describe("moving the focus between events", () => {
  it.each([false, true])("has one stop of Tab and moves by the arrows (disabled: %s)", (disabled) => {
    mount({ disabled });
    expect(stops()).toEqual(["offsite"]);
    cards()
      .find((card) => card.tabIndex === 0)
      ?.focus();
    const visited = ["ArrowDown", "ArrowDown", "ArrowRight", "ArrowLeft"].map((key) => {
      expect(press(key).defaultPrevented).toBe(true);
      expect(stops()).toEqual([focusedKey()]);
      return focusedKey();
    });
    expect(visited).toEqual(["early", "late", "next", "early"]);
  });

  it("scrolls as ever where there is no event to go to", () => {
    mount();
    container.querySelector<HTMLElement>('[data-key="next"]')?.focus();
    expect(press("ArrowDown").defaultPrevented).toBe(false);
    expect(focusedKey()).toBe("next");
  });

  it("keeps the stop when the calendar is drawn anew", () => {
    mount();
    container.querySelector<HTMLElement>('[data-key="late"]')?.focus();
    calendar.update({ items: [...ITEMS] });
    expect(stops()).toEqual(["late"]);
    expect(focusedKey()).toBe("late");
  });

  it("moves the focus to the closest event when the focused one is deleted", () => {
    let items = ITEMS;
    mount({
      onEventDelete: (item) => {
        items = items.filter((it) => it !== item);
        calendar.update({ items });
      },
    });
    container.querySelector<HTMLElement>('[data-key="late"]')?.focus();
    const visited = ["late", "early", "offsite", "next"].map((key) => {
      expect(focusedKey()).toBe(key);
      press("Delete");
      return focusedKey();
    });
    expect(visited).toEqual(["early", "offsite", "next", undefined]);
  });

  it("takes no focus when an event is deleted without it", async () => {
    mount();
    const card = container.querySelector<HTMLElement>('[data-key="late"]');
    card?.focus();
    card?.blur();
    await Promise.resolve();
    calendar.update({ items: ITEMS.filter((item) => item.id !== "late") });
    expect(document.activeElement).toBe(document.body);
    expect(stops()).toEqual(["early"]);
  });

  it("takes no focus when an event is deleted by the pointer, which showed none", () => {
    mount();
    const card = container.querySelector<HTMLElement>('[data-key="late"]');
    // as a button in the card, pressed, takes the focus
    card?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    card?.focus();
    calendar.update({ items: ITEMS.filter((item) => item.id !== "late") });
    expect(document.activeElement).toBe(document.body);
    expect(stops()).toEqual(["early"]);

    // pressed, then deleted by a key
    const next = container.querySelector<HTMLElement>('[data-key="early"]');
    next?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    next?.focus();
    press("Delete");
    calendar.update({ items: ITEMS.filter((item) => item.id !== "late" && item.id !== "early") });
    expect(focusedKey()).toBe("offsite");
  });

  it("passes over the controls inside the other events", () => {
    const button = (key: string) => container.querySelector<HTMLElement>(`[data-key="${key}"] button`);
    const renderEvent = (item: Item) => {
      const element = document.createElement("button");
      if (item.id === "next") element.tabIndex = 0;
      return element;
    };
    mount({ renderEvent });
    const reachable = () => ITEMS.map(({ id }) => id).filter((id) => button(id)?.tabIndex === 0);
    expect(reachable()).toEqual(["offsite"]);
    // the button pressed in another event: Tab goes on from there
    button("early")?.focus();
    expect(stops()).toEqual(["early"]);
    expect(reachable()).toEqual(["early"]);
    expect(button("early")?.hasAttribute("tabindex")).toBe(false);
    calendar.update({ items: [...ITEMS] });
    expect(reachable()).toEqual(["early"]);
  });

  it("moves in the month too", () => {
    mount({ view: "month" });
    expect(stops()).toEqual(["offsite"]);
    container.querySelector<HTMLElement>('[data-key="offsite"]')?.focus();
    press("ArrowRight");
    expect(focusedKey()).toBe("next");
  });
});

describe("Tab and the date picker's popover", () => {
  const toggle = () => container.querySelector<HTMLElement>(".ww-navigator__toggle");
  const popover = () => document.querySelector<HTMLElement>(".ww-popover");
  const last = () => popover()?.querySelector<HTMLElement>('.ww-popover__cell[tabindex="0"]');

  beforeEach(() => {
    mount();
    toggle()?.focus();
    toggle()?.click();
  });

  it("goes from the button into the popover, and back", () => {
    expect(press("Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(popover()?.querySelector("button"));
    expect(press("Tab", { shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(toggle());
    expect(popover()).toBeNull();
  });

  it("leaves the popover from its last stop, on from the button", () => {
    last()?.focus();
    // the browser moves the focus on from the button
    expect(press("Tab").defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(toggle());
    expect(popover()).toBeNull();
  });

  it("closes when the focus goes back from the button, and stays while it moves inside", () => {
    press("Tab");
    press("Tab");
    expect(popover()).not.toBeNull();
    toggle()?.focus();
    expect(press("Tab", { shiftKey: true }).defaultPrevented).toBe(false);
    expect(popover()).toBeNull();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { agendaView, createCalendar, createCalendarBase, type CalendarInstance, type CalendarOptions } from "../src";

type Item = { id: string; start: Date; end: Date; allDay?: boolean };

// 15 May 2024 is a Wednesday
const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const ITEMS: Item[] = [
  { id: "past", start: at(3, 10), end: at(3, 11) },
  { id: "now", start: at(15, 12), end: at(15, 13) },
  { id: "next", start: at(15, 15), end: at(15, 16) },
  { id: "trip", start: at(16), end: at(18), allDay: true },
  { id: "review", start: at(17, 10), end: at(17, 11) },
];

let container: HTMLElement;
let calendar: CalendarInstance<Item>;

function mount(options: Partial<CalendarOptions<Item>> = {}) {
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    view: "agenda",
    startWeek: 1,
    items: ITEMS,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    eventAllDayResolver: (item) => item.allDay ?? false,
    ...options,
  });
}

const textOf = (selector: string) =>
  [...container.querySelectorAll(selector)].map((element) => element.textContent ?? "");
const eventAt = (index: number) => {
  const event = container.querySelectorAll<HTMLElement>(".ww-agenda__event")[index];
  if (!event) throw new Error(`No event ${index}`);
  return event;
};
const press = (element: Element, key: string, init: KeyboardEventInit = {}) =>
  element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2024, 4, 15, 12, 40));
  container = document.createElement("div");
  document.body.append(container);
});
afterEach(() => {
  calendar.destroy();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("the agenda view", () => {
  it("offers the periods it lists in a date picker always shown", () => {
    // Monday 1 July 2024: the month and its first week begin at the same day
    mount({ viewValue: new Date(2024, 6, 1), renderDateNavigator: ({ datePicker }) => datePicker() });
    const days = () => container.querySelector(".ww-date-picker-panel .ww-popover__days");
    expect(days()).toBeNull();
    calendar.update({ views: { agenda: { period: "week" } } });
    expect(days()).not.toBeNull();
  });

  it("lists the events of the month by day, with the line of the current time", () => {
    mount();
    expect(textOf(".ww-navigator__label")).toEqual(["May 2024"]);
    expect(textOf(".ww-agenda__day")).toEqual([
      "3 Fri10:00 – 11:00past",
      "15 Today12:4012:00 – 13:00now15:00 – 16:00next",
      "16 ThuAll daytripday 1 of 2",
      "17 FriAll daytripday 2 of 210:00 – 11:00review",
    ]);
    vi.advanceTimersByTime(140 * 60_000 + 50);
    expect(textOf(".ww-agenda__day")[1]).toBe("15 Today12:00 – 13:00now15:0015:00 – 16:00next");
  });

  it("lists a week at a time, and the empty days, by its options", () => {
    const onChangeViewValue = vi.fn();
    mount({ views: { agenda: { period: "week", emptyDays: true } }, hiddenDays: [0], onChangeViewValue });
    expect(textOf(".ww-agenda__day-number")).toEqual(["13", "14", "15", "16", "17", "18"]);
    expect(textOf(".ww-agenda__empty")).toEqual(["No events", "No events", "No events"]);
    calendar.next();
    expect(onChangeViewValue).toHaveBeenLastCalledWith(at(20), "agenda");
    calendar.update({ views: { agenda: {} } });
    expect(textOf(".ww-navigator__label")).toEqual(["May 2024"]);
  });

  it("says that a period has no events", () => {
    mount();
    calendar.next();
    expect(textOf(".ww-agenda")).toEqual(["No events"]);
  });

  it("opens a day in the day view", () => {
    mount();
    container.querySelector<HTMLElement>("button.ww-agenda__date-button")?.click();
    expect(calendar.view).toBe("day");
    expect(calendar.viewValue).toEqual(at(3));
  });

  it("has no buttons on the dates without a view to open them in", () => {
    const base = createCalendarBase<Item>(container, {
      adapter: new DateFnsAdapter(),
      views: { agenda: agendaView() },
    });
    expect(base.view).toBe("agenda");
    expect(container.querySelector(".ww-agenda__date-button")?.tagName).toBe("SPAN");
    base.destroy();
    mount();
  });

  it("tells `renderEvent` the view and the part", () => {
    const renderEvent = vi.fn((item: Item) => item.id);
    mount({ renderEvent });
    const trip = ITEMS.find((item) => item.id === "trip");
    expect(renderEvent).toHaveBeenCalledWith(trip, "agenda", { isStart: true, isEnd: false, allDay: true });
    expect(renderEvent).toHaveBeenCalledWith(trip, "agenda", { isStart: false, isEnd: true, allDay: true });
  });

  it("goes through the events by the arrows, opens and deletes them", () => {
    const onEventEdit = vi.fn();
    const onEventDelete = vi.fn();
    mount({ onEventEdit, onEventDelete });
    eventAt(2).focus();
    press(eventAt(2), "ArrowDown");
    press(eventAt(3), "ArrowDown");
    // the second day of the trip
    expect(document.activeElement).toBe(eventAt(4));
    press(eventAt(4), "ArrowDown");
    press(eventAt(5), "Enter");
    expect(onEventEdit).toHaveBeenCalledWith(ITEMS[4]);
    press(eventAt(5), "ArrowLeft");
    expect(document.activeElement).toBe(eventAt(3));
    press(eventAt(3), "Delete");
    expect(onEventDelete).toHaveBeenCalledWith(ITEMS[3]);
    eventAt(0).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventEdit).toHaveBeenLastCalledWith(ITEMS[0]);
  });

  it("moves an event by the keyboard, and keeps the focus on it", () => {
    mount({
      onEventChange: (item, start, end) =>
        calendar.update({ items: ITEMS.map((other) => (other.id === item.id ? { ...other, start, end } : other)) }),
    });
    eventAt(5).focus();
    press(eventAt(5), "ArrowRight", { altKey: true });
    expect(textOf(".ww-agenda__day").at(-1)).toBe("18 Sat10:00 – 11:00review");
    expect((document.activeElement as HTMLElement).dataset.key).toBe("review");
  });
});

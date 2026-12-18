import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, type CalendarInstance, type CalendarOptions, type EventPart, type Recurrence } from "../src";

type Item = { id: string; title: string; start: Date; end: Date; rule?: Recurrence | string };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
const day = (date: number, hours = 0) => new Date(2024, 4, date, hours);

// every day at 07:00 from Friday 10 May, but Thursday 16 May: 13 May is the fourth
const gym: Item = {
  id: "gym",
  title: "Gym",
  start: day(10, 7),
  end: day(10, 8),
  rule: { frequency: "daily", exclude: [day(16, 7)] },
};

let container: HTMLElement;
let calendar: CalendarInstance<Item> | null = null;

function mount(items: Item[], options: Partial<CalendarOptions<Item>> = {}) {
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    items,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    eventRecurrenceResolver: (item) => item.rule,
    renderEvent: (item) => item.title,
    ...options,
  });
  return calendar;
}

const $ = (selector: string) => {
  const element = container.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`No ${selector}`);
  return element;
};
const keys = () =>
  [...container.querySelectorAll<HTMLElement>(".ww-dayweek__drawer .ww-event")].map((el) => el.dataset.key);

// jsdom has no layout: day columns are 100px wide from x 0, the timeline starts at y 0 with 1px a minute
function mockLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
    const drawer = (this as HTMLElement).closest<HTMLElement>(".ww-dayweek__drawer");
    if (drawer) return rect(Number(drawer.dataset.index) * 100, 0, 100, 1440);
    return rect(0, 0, 1000, 1440);
  });
}

function pointer(type: string, target: EventTarget, x: number, y: number) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      isPrimary: true,
      button: 0,
    })
  );
}

beforeEach(() => {
  if (!("PointerEvent" in window)) {
    class PointerEventPolyfill extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    Object.assign(window, { PointerEvent: PointerEventPolyfill });
  }
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  calendar?.destroy();
  calendar = null;
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("recurring events", () => {
  it("draws the occurrences of the dates shown, each with its place in the series", () => {
    const renderEvent = vi.fn((item: Item, _view: string, _part: EventPart) => item.title);
    mount([gym], { renderEvent });

    expect(keys()).toEqual(["gym:3", "gym:4", "gym:5", "gym:7", "gym:8", "gym:9"]);
    const parts = renderEvent.mock.calls.map(([, , part]) => part.occurrence);
    expect(parts[0]).toMatchObject({ seriesKey: "gym", index: 3, start: day(13, 7) });

    calendar?.next();
    expect(keys()).toEqual(["gym:10", "gym:11", "gym:12", "gym:13", "gym:14", "gym:15", "gym:16"]);
  });

  it("reads RRULE text", () => {
    mount([{ ...gym, rule: "FREQ=WEEKLY;BYDAY=MO,FR" }]);
    expect(keys()).toEqual(["gym:1", "gym:2"]);
  });

  it("tells which occurrence was moved, edited or deleted", () => {
    mockLayout();
    const onEventChange = vi.fn();
    const onEventEdit = vi.fn();
    const onEventDelete = vi.fn();
    mount([gym], { onEventChange, onEventEdit, onEventDelete });

    // Tuesday 14 May, 07:00 an hour later
    const tuesday = $('.ww-event[data-key="gym:4"]');
    pointer("pointerdown", tuesday, 150, 7 * 60 + 10);
    pointer("pointermove", document, 150, 7 * 60 + 40);
    pointer("pointermove", document, 150, 8 * 60 + 10);
    pointer("pointerup", document, 150, 8 * 60 + 10);
    expect(onEventChange).toHaveBeenCalledWith(gym, day(14, 8), day(14, 9), {
      allDay: false,
      occurrence: expect.objectContaining({ seriesKey: "gym", index: 4, start: day(14, 7) }),
    });

    const friday = $('.ww-event[data-key="gym:7"]');
    friday.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(onEventEdit).toHaveBeenCalledWith(gym, expect.objectContaining({ index: 7 }));
    friday.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    expect(onEventDelete).toHaveBeenCalledWith(gym, expect.objectContaining({ index: 7, start: day(17, 7) }));
  });
});

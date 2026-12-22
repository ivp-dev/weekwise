import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, type CalendarInstance, type CalendarOptions } from "../src";

type Item = { id: string; start: Date; end: Date };

// 17 May 2024 is a Friday
const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const REVIEW: Item = { id: "review", start: at(17, 10), end: at(17, 11) };

let container: HTMLElement;
let calendar: CalendarInstance<Item>;

function mount(options: Partial<CalendarOptions<Item>>) {
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    viewValue: at(17),
    startWeek: 1,
    items: [REVIEW],
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    ...options,
  });
}

const dates = () =>
  [...container.querySelectorAll(".ww-dayweek__day-number, .ww-month__day-number")].map((day) =>
    Number(day.textContent)
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(15, 9));
  container = document.createElement("div");
  document.body.append(container);
});
afterEach(() => {
  calendar.destroy();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("the days shown", () => {
  it("leaves hidden days out of the week and the month", () => {
    mount({ hiddenDays: [0, 6] });
    expect(dates()).toEqual([13, 14, 15, 16, 17]);
    calendar.setView("month");
    expect(dates()).toHaveLength(30);
    expect(container.querySelectorAll(".ww-month__weekday")).toHaveLength(5);
  });

  it("has as many columns in the month with the page's own days", () => {
    mount({ hiddenDays: [0, 6], view: "month", views: { month: { renderDay: (date) => String(date.getDate()) } } });
    const month = container.querySelector<HTMLElement>(".ww-month");
    expect(month?.style.getPropertyValue("--_ww-week-length")).toBe("5");
  });

  it("shows some days in a row, and tells the page of the first when it goes on", () => {
    const onChangeViewValue = vi.fn();
    mount({ views: { week: { days: 3 } }, onChangeViewValue });
    expect(dates()).toEqual([17, 18, 19]);
    calendar.next();
    expect(dates()).toEqual([20, 21, 22]);
    expect(onChangeViewValue).toHaveBeenLastCalledWith(at(20), "week");
  });

  it("keeps to the selected day when the number of days changes", () => {
    mount({});
    expect(dates()).toEqual([13, 14, 15, 16, 17, 18, 19]);
    calendar.update({ views: { week: { days: 2 } } });
    expect(dates()).toEqual([17, 18]);
  });

  it("moves an event over the hidden days by the keyboard", () => {
    const onEventChange = vi.fn();
    mount({ hiddenDays: [0, 6], onEventChange });
    container
      .querySelector('[data-key="review"]')
      ?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true }));
    expect(onEventChange).toHaveBeenCalledWith(REVIEW, at(20, 10), at(20, 11), { allDay: false });
  });
});

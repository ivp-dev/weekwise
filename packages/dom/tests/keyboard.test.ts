import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, type CalendarInstance, type CalendarOptions } from "../src";

type Item = { id: string; title: string; start: Date; end: Date; allDay?: boolean };

const at = (day: number, hour = 0, minute = 0) => new Date(2024, 4, day, hour, minute);
const STANDUP: Item = { id: "standup", title: "Standup", start: at(15, 9), end: at(15, 9, 30) };
const OFFSITE: Item = { id: "offsite", title: "Offsite", start: at(16), end: at(17), allDay: true };

let container: HTMLElement;
let calendar: CalendarInstance<Item>;
const onEventChange = vi.fn();

function mount(items: Item[], options: Partial<CalendarOptions<Item>> = {}) {
  let shown = items;
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    items,
    viewValue: at(15),
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    eventAllDayResolver: (item) => item.allDay ?? false,
    renderEvent: (item) => item.title,
    onEventChange: (item, start, end) => {
      onEventChange(item.id, start, end);
      shown = shown.map((it) => (it.id === item.id ? { ...it, start, end } : it));
      calendar.update({ items: shown });
    },
    ...options,
  });
}

const focusCard = (key: string) => container.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus();
const focusedKey = () => (document.activeElement as HTMLElement).dataset.key;
const announced = () => container.querySelector(".ww-calendar__announcer")?.textContent;
function press(key: string, shiftKey = false) {
  const event = new KeyboardEvent("keydown", { key, altKey: true, shiftKey, bubbles: true, cancelable: true });
  document.activeElement?.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(at(15, 10));
  container = document.createElement("div");
  document.body.append(container);
  onEventChange.mockClear();
});
afterEach(() => {
  calendar.destroy();
  container.remove();
  vi.useRealTimers();
});

describe("editing events by the keyboard", () => {
  it("moves and stretches an event of the timeline, keeps the focus on it and announces its time", () => {
    mount([STANDUP]);
    const announcer = container.querySelector(".ww-calendar__announcer");
    focusCard("standup");
    press("ArrowDown");
    expect(onEventChange).toHaveBeenLastCalledWith("standup", at(15, 9, 15), at(15, 9, 45));
    expect(announced()).toBe("15/05/2024, 09:15 - 09:45");
    // a live region made anew would not be read
    expect(container.querySelector(".ww-calendar__announcer")).toBe(announcer);
    press("ArrowRight");
    press("ArrowDown", true);
    expect(onEventChange).toHaveBeenLastCalledWith("standup", at(16, 9, 15), at(16, 10));
    expect(focusedKey()).toBe("standup");
  });

  it("moves an all-day event and announces its days", () => {
    mount([OFFSITE]);
    focusCard("offsite");
    press("ArrowRight", true);
    expect(onEventChange).toHaveBeenLastCalledWith("offsite", at(16), at(18));
    expect(announced()).toMatch(/16.*17/);
  });

  it("follows an event to the next week", () => {
    const onChangeViewValue = vi.fn();
    mount([{ ...STANDUP, start: at(19, 9), end: at(19, 10) }], { onChangeViewValue });
    focusCard("standup");
    press("ArrowRight");
    expect(onChangeViewValue).toHaveBeenCalledTimes(1);
    expect(calendar.viewValue).toEqual(at(20));
    expect(focusedKey()).toBe("standup");
  });

  it("lets the page keep the period it shows", () => {
    mount([{ ...STANDUP, start: at(19, 9), end: at(19, 10) }], {
      onChangeViewValue: () => calendar.update({ viewValue: at(15) }),
    });
    focusCard("standup");
    press("ArrowRight");
    expect(calendar.viewValue).toEqual(at(13));
  });

  it("moves an event by weeks in the month view, on a full day too", () => {
    const busy = Array.from({ length: 8 }, (_, idx) => ({
      id: `busy-${idx}`,
      title: `Busy ${idx}`,
      start: at(22, 1),
      end: at(22, 8),
    }));
    mount([...busy, STANDUP], { view: "month" });
    focusCard("standup");
    press("ArrowDown");
    expect(onEventChange).toHaveBeenLastCalledWith("standup", at(22, 9), at(22, 9, 30));
    expect(focusedKey()).toBe("standup");
  });

  it.each(["week", "month"] as const)("shows the focus ring on every part of an event in the %s view", (view) => {
    // across midnight, from one week of the month into the next
    const shift = {
      ...STANDUP,
      start: view === "week" ? at(15, 22) : at(19, 22),
      end: view === "week" ? at(16, 6) : at(20, 6),
    };
    mount([shift, OFFSITE], { view });
    const parts = () => [...container.querySelectorAll<HTMLElement>('[data-key="standup"]')];
    expect(parts()).toHaveLength(2);
    focusCard("standup");
    expect(parts().map((part) => part.hasAttribute("data-focused"))).toEqual([true, true]);
    press("ArrowLeft");
    expect(parts().every((part) => part.hasAttribute("data-focused"))).toBe(true);
    focusCard("offsite");
    expect(parts().some((part) => part.hasAttribute("data-focused"))).toBe(false);
  });

  it("changes nothing in a disabled calendar", () => {
    mount([STANDUP], { disabled: true });
    focusCard("standup");
    press("ArrowDown");
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("keeps the browser from going back where the event cannot go", () => {
    mount([{ ...STANDUP, start: at(15), end: at(15, 1) }]);
    focusCard("standup");
    expect(press("ArrowUp").defaultPrevented).toBe(true);
    expect(onEventChange).not.toHaveBeenCalled();
  });
});

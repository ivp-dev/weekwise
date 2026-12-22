import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "../../adapters/date-fns/src";
import { getEventKeyChange, isEventInRange, resolveEventChange, type CalendarView, type EventData } from "../src";

const dateUtils = new DateFnsAdapter();
// Thursday 16 May 2024
const at = (day: number, hour = 0, minute = 0) => new Date(2024, 4, day, hour, minute);

const event = (start: Date, end: Date, allDay = false): EventData => ({
  key: "a",
  date: start,
  start: start.getHours() * 60 + start.getMinutes(),
  duration: (end.getTime() - start.getTime()) / 60_000,
  allDay,
  value: null,
});

interface Options {
  view?: CalendarView;
  timeFrame?: [number, number];
  allowAcrossMidnight?: boolean;
  disabledDays?: number[];
}

/** The dates of `of` after a key like "Alt+Shift+ArrowUp", `null` or `undefined` as the function gives. */
function press(of: EventData, combo: string, options: Options = {}) {
  const { view = "week", timeFrame, allowAcrossMidnight = true, disabledDays = [] } = options;
  const keys = combo.split("+");
  const change = getEventKeyChange(
    dateUtils,
    of,
    {
      key: keys.at(-1) ?? "",
      altKey: keys.includes("Alt"),
      shiftKey: keys.includes("Shift"),
      ctrlKey: keys.includes("Ctrl"),
      metaKey: keys.includes("Meta"),
    },
    {
      view,
      timeStep: 15,
      bounds: { hourMin: timeFrame?.[0] ?? 0, hourMax: timeFrame?.[1] ?? 24, hideMinMaxTime: false },
      preventOutBoundsChanges: timeFrame !== undefined,
      allowAcrossMidnight,
      canEditDay: (date) => !disabledDays.includes(date.getDate()),
    }
  );
  if (!change) return change;
  const { start, end } = resolveEventChange(dateUtils, change.date, change.info, of.allDay);
  return [start, end];
}

describe("getEventKeyChange", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(at(15, 10));
  });
  afterEach(() => vi.useRealTimers());

  const meeting = event(at(16, 9), at(16, 10));

  it("leaves other keys alone", () => {
    expect(press(meeting, "ArrowUp")).toBeUndefined();
    expect(press(meeting, "Alt+Enter")).toBeUndefined();
    expect(press(meeting, "Ctrl+Alt+ArrowUp")).toBeUndefined();
    expect(press(meeting, "Meta+Alt+ArrowUp")).toBeUndefined();
  });

  it("moves an event of the timeline by a step or a day", () => {
    expect(press(meeting, "Alt+ArrowUp")).toEqual([at(16, 8, 45), at(16, 9, 45)]);
    expect(press(meeting, "Alt+ArrowDown")).toEqual([at(16, 9, 15), at(16, 10, 15)]);
    expect(press(meeting, "Alt+ArrowLeft")).toEqual([at(15, 9), at(15, 10)]);
    expect(press(meeting, "Alt+ArrowRight")).toEqual([at(17, 9), at(17, 10)]);
  });

  it("moves the end of an event of the timeline, no nearer than a step to its start", () => {
    expect(press(meeting, "Alt+Shift+ArrowDown")).toEqual([at(16, 9), at(16, 10, 15)]);
    expect(press(meeting, "Alt+Shift+ArrowUp")).toEqual([at(16, 9), at(16, 9, 45)]);
    expect(press(meeting, "Alt+Shift+ArrowRight")).toEqual([at(16, 9), at(17, 10)]);
    expect(press(meeting, "Alt+Shift+ArrowLeft")).toBeNull();
    expect(press(event(at(16, 9), at(16, 9, 15)), "Alt+Shift+ArrowUp")).toBeNull();
  });

  it("lengthens an event shorter than a step to one, off the steps too", () => {
    expect(press(event(at(16, 10, 5), at(16, 10, 10)), "Alt+Shift+ArrowDown")).toEqual([at(16, 10, 5), at(16, 10, 20)]);
  });

  it("goes from between two steps to the nearest one", () => {
    const odd = event(at(16, 9, 10), at(16, 9, 40));
    expect(press(odd, "Alt+ArrowDown")).toEqual([at(16, 9, 15), at(16, 9, 45)]);
    expect(press(odd, "Alt+ArrowUp")).toEqual([at(16, 9), at(16, 9, 30)]);
  });

  it("keeps an event within its day, and moves one across midnight", () => {
    expect(press(event(at(16), at(16, 1)), "Alt+ArrowUp")).toBeNull();
    expect(press(event(at(16, 23), at(17)), "Alt+ArrowDown")).toBeNull();
    expect(press(event(at(16), at(17, 2)), "Alt+ArrowUp")).toEqual([at(15, 23, 45), at(17, 1, 45)]);
  });

  it("does not stretch an event across midnight without allowAcrossMidnight", () => {
    const late = event(at(16, 23), at(17));
    expect(press(late, "Alt+Shift+ArrowDown")).toEqual([at(16, 23), at(17, 0, 15)]);
    expect(press(late, "Alt+Shift+ArrowDown", { allowAcrossMidnight: false })).toBeNull();
    expect(press(late, "Alt+ArrowRight", { allowAcrossMidnight: false })).toEqual([at(17, 23), at(18)]);
  });

  it("goes over days that take no events, but does not stretch over them", () => {
    const weekend = { disabledDays: [18, 19] };
    const friday = event(at(17, 9), at(17, 10));
    expect(press(friday, "Alt+ArrowRight", weekend)).toEqual([at(20, 9), at(20, 10)]);
    expect(press(friday, "Alt+Shift+ArrowRight", weekend)).toBeNull();
    expect(press(friday, "Alt+ArrowRight", { ...weekend, view: "month" })).toEqual([at(20, 9), at(20, 10)]);
  });

  it("keeps to the time frame and out of the past", () => {
    const frame = { timeFrame: [8, 18] as [number, number] };
    expect(press(event(at(16, 17), at(16, 18)), "Alt+ArrowDown", frame)).toBeNull();
    // not into the morning of the next day
    expect(press(event(at(16, 17), at(16, 18)), "Alt+Shift+ArrowDown", frame)).toBeNull();
    expect(press(event(at(16, 5), at(16, 6)), "Alt+ArrowDown", frame)).toEqual([at(16, 8), at(16, 9)]);
    expect(press(event(at(16, 5), at(16, 6)), "Alt+Shift+ArrowDown", frame)).toBeNull();
    // 09:00 today is over at 10:00
    expect(press(meeting, "Alt+ArrowLeft", frame)).toBeNull();
    expect(press(event(at(16, 11), at(16, 12)), "Alt+ArrowLeft", frame)).toEqual([at(15, 11), at(15, 12)]);
  });

  it("moves by days and weeks in the month view, keeping the time", () => {
    const month = { view: "month" } as const;
    expect(press(meeting, "Alt+ArrowRight", month)).toEqual([at(17, 9), at(17, 10)]);
    expect(press(meeting, "Alt+ArrowDown", month)).toEqual([at(23, 9), at(23, 10)]);
    expect(press(meeting, "Alt+ArrowUp", month)).toEqual([at(9, 9), at(9, 10)]);
    expect(press(meeting, "Alt+Shift+ArrowRight", month)).toEqual([at(16, 9), at(17, 10)]);
    expect(press(meeting, "Alt+Shift+ArrowLeft", month)).toBeNull();
  });

  it("moves and stretches an all-day event by days", () => {
    const trip = event(at(16), at(18), true);
    expect(press(trip, "Alt+ArrowRight")).toEqual([at(17), at(19)]);
    expect(press(trip, "Alt+Shift+ArrowRight")).toEqual([at(16), at(19)]);
    expect(press(trip, "Alt+Shift+ArrowLeft")).toEqual([at(16), at(17)]);
    expect(press(event(at(16), at(17), true), "Alt+Shift+ArrowLeft")).toBeNull();
    // up and down mean nothing in the row above the timeline
    expect(press(trip, "Alt+ArrowUp")).toBeNull();
  });
});

describe("isEventInRange", () => {
  it("takes an event that reaches into the range, not one that ends at its start", () => {
    const range = { start: at(13), end: at(20) };
    expect(isEventInRange(dateUtils, event(at(12, 23), at(13, 1)), range)).toBe(true);
    expect(isEventInRange(dateUtils, event(at(12, 23), at(13)), range)).toBe(false);
    expect(isEventInRange(dateUtils, event(at(20), at(20, 1)), range)).toBe(false);
  });
});

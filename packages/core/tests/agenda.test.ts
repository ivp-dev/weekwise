import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import { LuxonAdapter } from "@weekwise/adapter-luxon";

import {
  arrangeAllDayRow,
  arrangeMonthWeek,
  buildEventMap,
  formatAgendaTime,
  getAgendaDays,
  getAgendaNotes,
  getAgendaNow,
  getAgendaSlot,
  getDatePickerModel,
  getDayTarget,
  getEventNavigation,
  getNavigationDay,
  getShownDays,
  getViewChangeTarget,
  getViewHeading,
  getViewName,
  getViewRange,
  groupEventsByDay,
  normalizeViewValue,
  openDatePicker,
  parseEventSlot,
  resolveMessages,
  type Recurrence,
} from "../src";

interface Item {
  id: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  rule?: Recurrence;
}

const dateUtils = new DateFnsAdapter();
const messages = resolveMessages("en");
const MONDAY = 1;
const MONTH = getShownDays();
// the agenda's week is whole, whatever days the week view shows
const WEEK = getShownDays(undefined, 3, "week");
// December 2026: the 22nd is a Tuesday
const on = (day: number, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute);

const mapOf = (items: Item[], shown = MONTH, value = on(1)) =>
  buildEventMap(
    items,
    {
      eventKeyResolver: (item) => item.id,
      eventTimeFrameResolver: ({ start, end }) => ({ start, end }),
      eventAllDayResolver: (item) => item.allDay ?? false,
      eventRecurrenceResolver: (item) => item.rule,
    },
    dateUtils,
    { hourMin: 0, hideMinMaxTime: false },
    getViewRange(dateUtils, "agenda", value, MONDAY, shown)
  );
const list = (items: Item[], { shown = MONTH, value = on(1), emptyDays = false } = {}) =>
  getAgendaDays(dateUtils, mapOf(items, shown, value), value, MONDAY, shown, { emptyDays });
/** The list as text: the day, then the time, key and notes of each event. */
const textOf = (days: ReturnType<typeof list>) =>
  days.map(({ date, events }) => [
    date.getDate(),
    ...events.map((event) =>
      [formatAgendaTime(dateUtils, event, messages), event.key, ...getAgendaNotes(event, messages)].join(" | ")
    ),
  ]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(on(22, 12, 40));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the days of the agenda", () => {
  it("lists the days with events, and today, by time", () => {
    const days = list([
      { id: "late", start: on(24, 15), end: on(24, 16) },
      { id: "early", start: on(24, 9), end: on(24, 9, 30) },
      { id: "past", start: on(3, 11), end: on(3, 12) },
      { id: "january", start: new Date(2027, 0, 1, 9), end: new Date(2027, 0, 1, 10) },
    ]);
    expect(textOf(days)).toEqual([
      [3, "11:00 – 12:00 | past"],
      [22],
      [24, "09:00 – 09:30 | early", "15:00 – 16:00 | late"],
    ]);
    expect(days.map(({ index, isPast, isToday, isStart }) => ({ index, isPast, isToday, isStart }))).toEqual([
      { index: 2, isPast: true, isToday: false, isStart: false },
      { index: 21, isPast: false, isToday: true, isStart: true },
      { index: 23, isPast: false, isToday: false, isStart: false },
    ]);
  });

  it("lists an event of several days in each of them", () => {
    const days = list([
      { id: "trip", start: on(25), end: on(28), allDay: true },
      { id: "move", start: on(26, 13), end: on(28, 8) },
      { id: "night", start: on(23, 22), end: on(24, 6) },
      { id: "gym", start: on(23, 7), end: on(23, 8) },
    ]);
    expect(textOf(days)).toEqual([
      [22],
      [23, "07:00 – 08:00 | gym", "from 22:00 | night | day 1 of 2"],
      [24, "until 06:00 | night | day 2 of 2"],
      [25, "All day | trip | day 1 of 3"],
      [26, "All day | trip | day 2 of 3", "from 13:00 | move | day 1 of 3"],
      [27, "All day | trip | day 3 of 3", "All day | move | day 2 of 3"],
      [28, "until 08:00 | move | day 3 of 3"],
    ]);
  });

  it("lists an event that goes on from the month before, and each occurrence of a recurring one", () => {
    const rule: Recurrence = { frequency: "weekly" };
    const days = list([
      { id: "trip", start: new Date(2026, 10, 29), end: on(2), allDay: true },
      { id: "sync", start: new Date(2026, 10, 2, 10), end: new Date(2026, 10, 2, 11), rule },
    ]);
    expect(textOf(days)[0]).toEqual([1, "All day | trip | day 3 of 3"]);
    expect(textOf(days).slice(1)).toEqual([
      [7, "10:00 – 11:00 | sync:5 | repeats"],
      [14, "10:00 – 11:00 | sync:6 | repeats"],
      [21, "10:00 – 11:00 | sync:7 | repeats"],
      [22],
      [28, "10:00 – 11:00 | sync:8 | repeats"],
    ]);
  });

  it("writes the time of a whole day, an end at midnight and an event of no length", () => {
    const days = list([
      { id: "whole", start: on(22), end: on(23) },
      { id: "evening", start: on(22, 22), end: on(23) },
      { id: "call", start: on(22, 9), end: on(22, 9) },
    ]);
    expect(textOf(days)).toEqual([[22, "All day | whole", "09:00 | call", "22:00 – 00:00 | evening"]]);
  });

  it("lists the empty days with `emptyDays`, but not the hidden ones", () => {
    expect(list([], { emptyDays: true })).toHaveLength(31);
    const shown = getShownDays([0, 6], undefined, "week");
    const days = list([{ id: "hike", start: on(26, 9), end: on(26, 10) }], { shown, value: on(21), emptyDays: true });
    expect(textOf(days)).toEqual([[21], [22], [23], [24], [25]]);
  });

  it("opens at the next day listed where today is hidden, and at the top away from today", () => {
    const items = [21, 24].map((day) => ({ id: String(day), start: on(day, 9), end: on(day, 10) }));
    const noTuesdays = list(items, { shown: getShownDays([2]) });
    expect(noTuesdays.map(({ date, isStart }) => [date.getDate(), isStart])).toEqual([
      [21, false],
      [24, true],
    ]);
    expect(list(items, { value: new Date(2026, 10, 1) })).toEqual([]);
  });

  it("takes the line of the current time down an event as it goes on, and over the border of two", () => {
    const [, today] = list([
      { id: "holiday", start: on(22), end: on(23), allDay: true },
      { id: "night", start: on(21, 22), end: on(22, 6) },
      { id: "call", start: on(22, 12), end: on(22, 13) },
      { id: "late", start: on(22, 22), end: on(23, 2) },
    ]);
    const nowAt = (hour: number, minute = 0, events = today.events) => {
      vi.setSystemTime(on(22, hour, minute));
      return getAgendaNow(dateUtils, events);
    };
    // of an event across midnight, the part of today
    expect(nowAt(3)).toEqual({ index: 1, progress: 0.5 });
    expect(nowAt(9)).toEqual({ index: 2, progress: 0 });
    expect(nowAt(12, 15)).toEqual({ index: 2, progress: 0.25 });
    expect(nowAt(13)).toEqual({ index: 3, progress: 0 });
    expect(nowAt(23)).toEqual({ index: 3, progress: 0.5 });
    // after the last one, under the all-day ones, before the first one, and of none
    expect(nowAt(14, 0, today.events.slice(0, 3))).toEqual({ index: 2, progress: 1 });
    expect(nowAt(14, 0, today.events.slice(0, 1))).toEqual({ index: 0, progress: 1 });
    expect(nowAt(9, 0, today.events.slice(2))).toEqual({ index: 0, progress: 0 });
    expect(nowAt(9, 0, [])).toBeNull();
  });

  it("keeps the days of an event as the clocks change", () => {
    const berlin = new LuxonAdapter({ timeZone: "Europe/Berlin", locale: "en-GB" });
    // back an hour on 25 October 2026, on an hour on 28 March 2027
    for (const [first, next] of [
      ["2026-10-24", "2026-10-27"],
      ["2027-03-27", "2027-03-30"],
    ]) {
      const items = [{ start: berlin.parseISO(first), end: berlin.parseISO(next) }];
      const map = buildEventMap(
        items,
        { eventTimeFrameResolver: (item) => item, eventAllDayResolver: () => true },
        berlin,
        { hourMin: 0, hideMinMaxTime: false }
      );
      expect(groupEventsByDay(map, berlin).size).toBe(3);
      // its bar too, in the month and above the timeline
      const shown = Array.from({ length: 7 }, (_, index) => berlin.addDays(items[0].start, index));
      expect(arrangeAllDayRow(map, berlin, shown, 3).bars).toMatchObject([{ column: 0, span: 3, isEnd: true }]);
      expect(arrangeMonthWeek(map, berlin, shown, 3).bars).toMatchObject([{ column: 0, span: 3, isEnd: true }]);
      const night = [
        { start: berlin.setHours(items[0].start, 22), end: berlin.setHours(berlin.addDays(items[0].start, 1), 6) },
      ];
      const nights = buildEventMap(night, { eventTimeFrameResolver: (item) => item }, berlin, {
        hourMin: 0,
        hideMinMaxTime: false,
      });
      const days = getAgendaDays(berlin, nights, items[0].start, MONDAY, MONTH);
      expect(days.flatMap(({ events }) => events.map((e) => formatAgendaTime(berlin, e, messages)))).toEqual([
        "from 22:00",
        "until 06:00",
      ]);
    }
  });
});

describe("the period of the agenda", () => {
  it("is a month by default, or a whole week", () => {
    expect(getShownDays(undefined, undefined, "month")).toBe(getShownDays());
    expect(normalizeViewValue(dateUtils, "agenda", on(22), MONDAY)).toEqual(on(1));
    expect(getViewRange(dateUtils, "agenda", on(22), MONDAY)).toEqual({ start: on(1), end: new Date(2027, 0, 1) });
    expect(getViewRange(dateUtils, "agenda", on(22), MONDAY, WEEK)).toEqual({ start: on(21), end: on(28) });
    expect(getViewHeading(dateUtils, "agenda", on(1), MONDAY)).toBe(getViewHeading(dateUtils, "month", on(1), MONDAY));
    expect(getViewHeading(dateUtils, "agenda", on(21), MONDAY, WEEK)).toBe(
      getViewHeading(dateUtils, "week", on(21), MONDAY)
    );
    expect(getViewName("en", messages, "agenda", WEEK)).toBe("Agenda");
  });

  it("is what the arrows go by, the selected day kept", () => {
    expect(getNavigationDay(dateUtils, "agenda", on(1), on(22), 1)).toEqual(new Date(2027, 0, 22));
    expect(getNavigationDay(dateUtils, "agenda", on(21), on(22), -1, WEEK)).toEqual(on(15));
  });

  it("keeps the selected day when the view is switched", () => {
    const go = (from: "week" | "agenda", to: "week" | "agenda", value: Date, shown = MONTH) =>
      getViewChangeTarget(dateUtils, from, to, value, MONDAY, on(10), shown);
    expect(go("agenda", "week", on(1))).toEqual(on(7));
    expect(go("week", "agenda", on(7))).toEqual(on(1));
    expect(go("agenda", "week", on(7), WEEK)).toEqual(on(10));
  });

  it("is what the date picker picks", () => {
    const pickerOf = (shown = MONTH) => ({
      dateUtils,
      view: "agenda" as const,
      viewValue: on(21),
      startWeek: 1 as const,
      shown,
    });
    expect(openDatePicker(pickerOf()).level).toBe("months");
    const week = pickerOf(WEEK);
    const model = getDatePickerModel(week, openDatePicker(week));
    expect(model.isWeekPick).toBe(true);
    expect(model.rows.flat().filter((cell) => cell.isSelected)).toHaveLength(7);
  });

  it("opens a day in the day view, else in the week view", () => {
    expect(getDayTarget(["day", "week", "month", "year", "agenda"], "agenda")).toBe("day");
    expect(getDayTarget(["week", "agenda"], "agenda")).toBe("week");
    expect(getDayTarget(["month", "year", "agenda"], "agenda")).toBeUndefined();
    expect(getDayTarget(["agenda", "year"], "year")).toBeUndefined();
  });
});

describe("the arrow keys in the agenda", () => {
  const cards = [
    { key: "a", slot: getAgendaSlot(0, 0) },
    { key: "trip", slot: getAgendaSlot(0, 1) },
    { key: "trip", slot: getAgendaSlot(3, 0) },
    { key: "b", slot: getAgendaSlot(3, 1) },
    { key: "c", slot: getAgendaSlot(9, 0) },
  ].map(({ key, slot }) => ({ key, ...parseEventSlot(slot) }));
  const press = (index: number, key: string) => {
    const none = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
    return getEventNavigation(cards, index, cards[index].first, { key, ...none })?.index;
  };

  it("go through the list, a long event in each of its days", () => {
    expect([0, 1, 2, 3, 4].map((index) => press(index, "ArrowDown"))).toEqual([1, 2, 3, 4, undefined]);
    expect([0, 1, 2, 3, 4].map((index) => press(index, "ArrowUp"))).toEqual([undefined, 0, 1, 2, 3]);
  });

  it("go to the first event of another day", () => {
    expect([0, 1, 3, 4].map((index) => press(index, "ArrowRight"))).toEqual([2, 2, 4, undefined]);
    expect([1, 3, 4].map((index) => press(index, "ArrowLeft"))).toEqual([undefined, 0, 2]);
  });
});

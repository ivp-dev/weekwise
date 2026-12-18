import { describe, expect, it } from "vitest";

import { DateFnsAdapter } from "../../adapters/date-fns/src";
import {
  buildEventMap,
  excludeOccurrence,
  formatRecurrenceRule,
  getOccurrences,
  getViewRange,
  moveRecurrence,
  parseRecurrenceRule,
  splitRecurrence,
  type Recurrence,
} from "../src";

const dateUtils = new DateFnsAdapter();
const bounds = { hourMin: 0, hideMinMaxTime: false };
// Monday, 13 May 2024, 09:00
const MON = new Date(2024, 4, 13, 9);
const day = (month: number, date: number, hours = 9, minutes = 0) => new Date(2024, month - 1, date, hours, minutes);

/** Starts of the occurrences in a range, as "5-13 09:00". */
function starts(rule: Recurrence, from: Date, to: Date, start = MON, duration = 30) {
  return getOccurrences(dateUtils, start, duration, rule, from, to).map(
    ({ start: date, index }) =>
      `${index}: ${date.getMonth() + 1}-${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
  );
}

describe("occurrences", () => {
  it("repeats daily, every other day, at the event's time", () => {
    expect(starts({ frequency: "daily" }, day(5, 13, 0), day(5, 16, 0))).toEqual([
      "0: 5-13 09:00",
      "1: 5-14 09:00",
      "2: 5-15 09:00",
    ]);
    expect(starts({ frequency: "daily", interval: 2 }, day(5, 13, 0), day(5, 19, 0))).toEqual([
      "0: 5-13 09:00",
      "1: 5-15 09:00",
      "2: 5-17 09:00",
    ]);
  });

  it("counts the occurrences before a range far after the start", () => {
    // 13 May + 200 days
    expect(starts({ frequency: "daily" }, new Date(2024, 10, 29), new Date(2024, 10, 30))).toEqual([
      "200: 11-29 09:00",
    ]);
    expect(starts({ frequency: "weekly", weekDays: [1, 3] }, new Date(2024, 10, 25), new Date(2024, 11, 2))).toEqual([
      // 28 weeks on: two a week after the first Monday, the first Wednesday is 1
      "56: 11-25 09:00",
      "57: 11-27 09:00",
    ]);
  });

  it("takes in an occurrence that started before the range and still lasts", () => {
    // 22:00 to 02:00 the next day
    const late = day(5, 13, 22);
    expect(starts({ frequency: "daily" }, day(5, 15, 0), day(5, 16, 0), late, 240)).toEqual([
      "1: 5-14 22:00",
      "2: 5-15 22:00",
    ]);
  });

  it("repeats weekly on given days, every other week", () => {
    expect(starts({ frequency: "weekly", weekDays: [1, 3, 5] }, day(5, 13, 0), day(5, 20, 0))).toEqual([
      "0: 5-13 09:00",
      "1: 5-15 09:00",
      "2: 5-17 09:00",
    ]);
    expect(starts({ frequency: "weekly", interval: 2, weekDays: [2] }, day(5, 13, 0), day(6, 12, 0))).toEqual([
      // the event, on a Monday, is the first; then the Tuesdays of every other week
      "0: 5-13 09:00",
      "1: 5-14 09:00",
      "2: 5-28 09:00",
      "3: 6-11 09:00",
    ]);
  });

  it("repeats monthly on the day, the last day, or the nth weekday", () => {
    const jan31 = new Date(2024, 0, 31, 9);
    // February, April and June have no 31st
    expect(starts({ frequency: "monthly" }, jan31, new Date(2024, 6, 1), jan31)).toEqual([
      "0: 1-31 09:00",
      "1: 3-31 09:00",
      "2: 5-31 09:00",
    ]);
    expect(starts({ frequency: "monthly", monthDay: -1 }, jan31, new Date(2024, 3, 1), jan31)).toEqual([
      "0: 1-31 09:00",
      "1: 2-29 09:00",
      "2: 3-31 09:00",
    ]);
    // the second Tuesday: 14 May, 11 June, 9 July
    expect(starts({ frequency: "monthly", weekOfMonth: 2, weekDay: 2 }, day(5, 1), day(8, 1), day(5, 14))).toEqual([
      "0: 5-14 09:00",
      "1: 6-11 09:00",
      "2: 7-9 09:00",
    ]);
    // the last Friday: 31 May, 28 June
    expect(starts({ frequency: "monthly", weekOfMonth: -1, weekDay: 5 }, day(5, 1), day(7, 1), day(5, 31))).toEqual([
      "0: 5-31 09:00",
      "1: 6-28 09:00",
    ]);
  });

  it("repeats yearly, skipping 29 February in other years", () => {
    const leap = new Date(2024, 1, 29, 9);
    const all = getOccurrences(dateUtils, leap, 30, { frequency: "yearly" }, leap, new Date(2033, 0, 1));
    expect(all.map(({ start, index }) => [start.getFullYear(), index])).toEqual([
      [2024, 0],
      [2028, 1],
      [2032, 2],
    ]);
  });

  it("stops after count or until, and leaves out excluded occurrences", () => {
    const range = [day(5, 1, 0), day(6, 1, 0)] as const;
    expect(starts({ frequency: "daily", count: 3 }, ...range)).toEqual([
      "0: 5-13 09:00",
      "1: 5-14 09:00",
      "2: 5-15 09:00",
    ]);
    expect(starts({ frequency: "daily", until: day(5, 15) }, ...range)).toHaveLength(3);
    expect(starts({ frequency: "daily", until: day(5, 15, 8, 59) }, ...range)).toHaveLength(2);
    expect(starts({ frequency: "daily", count: 3, exclude: [day(5, 14)] }, ...range)).toEqual([
      "0: 5-13 09:00",
      "2: 5-15 09:00",
    ]);
  });
});

describe("RRULE", () => {
  it("reads the rules calendars store", () => {
    expect(parseRecurrenceRule(dateUtils, "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=10")).toEqual({
      frequency: "weekly",
      interval: 2,
      weekDays: [1, 3],
      count: 10,
    });
    expect(parseRecurrenceRule(dateUtils, "FREQ=MONTHLY;BYDAY=-1FR")).toEqual({
      frequency: "monthly",
      weekDay: 5,
      weekOfMonth: -1,
    });
    // WKST changes nothing but weekly rules
    expect(parseRecurrenceRule(dateUtils, "FREQ=MONTHLY;WKST=SU")).toEqual({ frequency: "monthly" });
    expect(parseRecurrenceRule(dateUtils, "FREQ=MONTHLY;BYMONTHDAY=-1")).toEqual({
      frequency: "monthly",
      monthDay: -1,
    });
    expect(parseRecurrenceRule(dateUtils, "FREQ=DAILY;UNTIL=20240630T070000Z").until).toEqual(
      new Date(Date.UTC(2024, 5, 30, 7))
    );
    // a date: the whole of that day
    expect(parseRecurrenceRule(dateUtils, "FREQ=DAILY;UNTIL=20240630").until).toEqual(
      new Date(2024, 5, 30, 23, 59, 59)
    );
  });

  it("refuses what it cannot repeat by", () => {
    expect(() => parseRecurrenceRule(dateUtils, "BYDAY=MO")).toThrow(/FREQ/);
    expect(() => parseRecurrenceRule(dateUtils, "FREQ=HOURLY")).toThrow(/FREQ/);
    expect(() => parseRecurrenceRule(dateUtils, "FREQ=MONTHLY;BYSETPOS=-1;BYDAY=MO")).toThrow(/BYSETPOS/);
    expect(() => parseRecurrenceRule(dateUtils, "FREQ=MONTHLY;BYDAY=MO")).toThrow(/BYDAY/);
    expect(() => parseRecurrenceRule(dateUtils, "FREQ=WEEKLY;BYDAY=2MO")).toThrow(/BYDAY/);
    expect(() => parseRecurrenceRule(dateUtils, "FREQ=DAILY;INTERVAL=0")).toThrow(/INTERVAL/);
    expect(() => parseRecurrenceRule(dateUtils, "FREQ=MONTHLY;BYDAY=2TU;BYMONTHDAY=3")).toThrow(/not both/);
    expect(() => parseRecurrenceRule(dateUtils, "FREQ=MONTHLY;BYMONTHDAY=32")).toThrow(/BYMONTHDAY/);
  });

  it("writes a rule it reads back", () => {
    const rules = [
      "FREQ=WEEKLY;INTERVAL=2;COUNT=10;BYDAY=MO,WE",
      "FREQ=MONTHLY;BYDAY=2TU",
      "FREQ=MONTHLY;BYMONTHDAY=-1",
      "FREQ=DAILY;UNTIL=20240630T070000Z",
      "FREQ=YEARLY",
    ];
    for (const rule of rules) {
      expect(formatRecurrenceRule(dateUtils, parseRecurrenceRule(dateUtils, rule))).toBe(rule);
    }
  });
});

describe("the type of a rule", () => {
  it("takes each frequency's own fields only", () => {
    const rules: Recurrence[] = [
      { frequency: "weekly", weekDays: [1, 3], weekStart: 0 },
      { frequency: "monthly", monthDay: -1 },
      { frequency: "monthly", weekOfMonth: 2, weekDay: 2 },
      // @ts-expect-error: a day of the week is weekly or monthly
      { frequency: "daily", weekDays: [1] },
      // @ts-expect-error: the week of the month is monthly
      { frequency: "yearly", weekOfMonth: 2 },
      // @ts-expect-error: a day of the month, or a day of a week of the month, not both
      { frequency: "monthly", monthDay: 3, weekOfMonth: 2 },
      // @ts-expect-error: no month has a 32nd
      { frequency: "monthly", monthDay: 32 },
      // @ts-expect-error: no month has a sixth week
      { frequency: "monthly", weekOfMonth: 6 },
      // @ts-expect-error: the days of the week are 0 to 6
      { frequency: "weekly", weekDays: [7] },
    ];
    expect(rules).toHaveLength(9);
  });
});

describe("editing a series", () => {
  const rule: Recurrence = { frequency: "daily", count: 10, exclude: [day(5, 14), day(5, 20)] };

  it("takes one occurrence out", () => {
    expect(excludeOccurrence(rule, day(5, 16)).exclude).toEqual([day(5, 14), day(5, 20), day(5, 16)]);
  });

  it("moves a series' days, end and excluded dates with it", () => {
    const weekly: Recurrence = {
      frequency: "weekly",
      weekDays: [1, 3, 6],
      until: day(6, 30, 9),
      exclude: [day(5, 15)],
    };
    // Monday 09:00 to Tuesday 10:30
    expect(moveRecurrence(dateUtils, weekly, day(5, 13), day(5, 14, 10, 30))).toEqual({
      frequency: "weekly",
      weekDays: [2, 4, 0],
      until: day(7, 1, 10, 30),
      exclude: [day(5, 16, 10, 30)],
    });
    expect(moveRecurrence(dateUtils, { frequency: "monthly", monthDay: 15 }, day(5, 15), day(5, 14))).toEqual({
      frequency: "monthly",
      monthDay: 14,
    });
    // the last Friday, a day later: the last Saturday
    expect(
      moveRecurrence(dateUtils, { frequency: "monthly", weekOfMonth: -1, weekDay: 5 }, day(5, 31), day(6, 1))
    ).toEqual({
      frequency: "monthly",
      weekOfMonth: -1,
      weekDay: 6,
    });
  });

  it("splits a series at an occurrence, by count or by date", () => {
    const { before, after } = splitRecurrence(dateUtils, rule, { index: 4, start: day(5, 17) });
    expect(before).toEqual({ frequency: "daily", count: 4, exclude: [day(5, 14)] });
    expect(after).toEqual({ frequency: "daily", count: 6, exclude: [day(5, 20)] });

    const open = splitRecurrence(dateUtils, { frequency: "weekly" }, { index: 3, start: day(6, 3) });
    expect(open.before.until).toEqual(new Date(2024, 5, 3, 8, 59, 59));
    expect(open.after).toEqual({ frequency: "weekly", exclude: [] });
  });
});

describe("recurring events in the event map", () => {
  type Item = { id: string; start: Date; end: Date; rule?: Recurrence | string };
  const resolvers = {
    eventKeyResolver: (item: Item) => item.id,
    eventTimeFrameResolver: (item: Item) => ({ start: item.start, end: item.end }),
    eventRecurrenceResolver: (item: Item) => item.rule,
  };
  const items: Item[] = [
    { id: "standup", start: MON, end: day(5, 13, 9, 15), rule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
    { id: "lunch", start: day(5, 14, 12), end: day(5, 14, 13) },
  ];

  it("is one event per occurrence in the range, keyed by its place in the series", () => {
    const map = buildEventMap(items, resolvers, dateUtils, bounds, getViewRange(dateUtils, "week", day(5, 20), 1));
    expect([...map.keys()]).toEqual(["standup:5", "standup:6", "standup:7", "standup:8", "standup:9", "lunch"]);
    const thursday = map.get("standup:8");
    expect(thursday).toMatchObject({ date: day(5, 23), start: 9 * 60, duration: 15, value: items[0] });
    expect(thursday?.occurrence).toMatchObject({ seriesKey: "standup", index: 8, start: day(5, 23) });
    expect(thursday?.occurrence?.recurrence).toEqual({ frequency: "weekly", weekDays: [1, 2, 3, 4, 5] });
    expect(map.get("lunch")?.occurrence).toBeUndefined();
  });

  it("is the first occurrence alone without a range", () => {
    const map = buildEventMap(items, resolvers, dateUtils, bounds);
    expect([...map.keys()]).toEqual(["standup:0", "lunch"]);
  });

  it("gives the dates each view shows", () => {
    expect(getViewRange(dateUtils, "day", day(5, 15, 10), 1)).toEqual({ start: day(5, 15, 0), end: day(5, 16, 0) });
    expect(getViewRange(dateUtils, "week", day(5, 15), 1)).toEqual({ start: day(5, 13, 0), end: day(5, 20, 0) });
    expect(getViewRange(dateUtils, "month", day(5, 15), 1)).toEqual({ start: day(4, 29, 0), end: day(6, 10, 0) });
    expect(getViewRange(dateUtils, "year", day(5, 15), 1)).toEqual({
      start: new Date(2024, 0, 1),
      // the grid of December: from Monday 25 November, 42 days
      end: new Date(2025, 0, 6),
    });
  });
});

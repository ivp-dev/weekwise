import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The reference adapter, imported from source: core itself has no date library.
import { enUS } from "date-fns/locale/en-US";
import { ru } from "date-fns/locale/ru";
import { zhCN } from "date-fns/locale/zh-CN";

import { LuxonAdapter } from "@weekwise/adapter-luxon";
import { DateFnsAdapter } from "../../adapters/date-fns/src";
import {
  ALL_VIEWS,
  canCoverDates,
  canResizeInTimeFrame,
  getViewList,
  getViewTimeOptions,
  resolveView,
  arrangeEventsByDay,
  getChangedEventPreview,
  getEventPreview,
  getRangePreview,
  moveToDay,
  buildEventMap,
  buildTimeRows,
  formatDateTimeLong,
  formatNowOffset,
  formatTimelineRange,
  fromDayMinutes,
  fitsFrameEdges,
  fitsTimeFrameDates,
  placeEventRange,
  resizeEventRange,
  getEventDayCount,
  keepsToDays,
  splitIntoDays,
  toDayMinutes,
  getEventTimeFrameFromInfo,
  getMonthGrid,
  getMonthNewEventInfo,
  getNavigationTarget,
  getViewChangeTarget,
  getNowOffset,
  getTimeFrame,
  getTimelineRange,
  getViewHeading,
  getVisibleDays,
  getWeekdayNames,
  groupEventsByDay,
  getDayKey,
  arrangeMonthWeek,
  arrangeAllDayRow,
  getKeptEvent,
  type KeptEvent,
  isWholeDays,
  resolveEventChange,
  dropInAllDayRow,
  getMonthLaneCount,
  formatMonthName,
  getDayTarget,
  getNavigationDay,
  getYearDayTarget,
  getYearFocusDay,
  getYearMonths,
  resizeEventDays,
  normalizeViewValue,
  timelineToChangeInfo,
} from "../src";

const dateUtils = new DateFnsAdapter();
// Wednesday, 15 May 2024
const WED = new Date(2024, 4, 15, 10, 30);
const bounds = { hourMin: 0, hourMax: 24, hideMinMaxTime: false };

describe("view value and navigation", () => {
  it("normalizes the view value to the first visible day", () => {
    expect(normalizeViewValue(dateUtils, "day", WED, 1)).toEqual(WED);
    expect(normalizeViewValue(dateUtils, "week", WED, 1)).toEqual(new Date(2024, 4, 13));
    expect(normalizeViewValue(dateUtils, "week", WED, 0)).toEqual(new Date(2024, 4, 12));
    expect(normalizeViewValue(dateUtils, "month", WED, 1)).toEqual(new Date(2024, 4, 1));
    expect(normalizeViewValue(dateUtils, "year", WED, 1)).toEqual(new Date(2024, 0, 1));
  });

  it("navigates by one view step", () => {
    expect(getNavigationTarget(dateUtils, "day", WED, 1, 1)).toEqual(new Date(2024, 4, 16, 10, 30));
    expect(getNavigationTarget(dateUtils, "week", WED, -1, 1)).toEqual(new Date(2024, 4, 6));
    expect(getNavigationTarget(dateUtils, "month", WED, 1, 1)).toEqual(new Date(2024, 5, 1));
    expect(getNavigationTarget(dateUtils, "week", WED, 0, 1)).toEqual(new Date(2024, 4, 13));
    expect(getNavigationTarget(dateUtils, "year", WED, 1, 1)).toEqual(new Date(2025, 0, 1));
    expect(getNavigationTarget(dateUtils, "year", WED, -1, 1)).toEqual(new Date(2023, 0, 1));
    expect(getNavigationTarget(dateUtils, "year", WED, 0, 1)).toEqual(new Date(2024, 0, 1));
  });
});

describe("switching views", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 3, 10)); // Thursday 3 Dec 2026
  });
  afterEach(() => vi.useRealTimers());

  const weekOfToday = new Date(2026, 10, 30); // Mon 30 Nov – Sun 6 Dec

  it("anchors on the selected day when the period shown holds it", () => {
    const march = new Date(2026, 2, 1);
    const wed18 = new Date(2026, 2, 18);
    expect(getViewChangeTarget(dateUtils, "month", "day", march, 1, wed18)).toEqual(wed18);
    expect(getViewChangeTarget(dateUtils, "month", "week", march, 1, wed18)).toEqual(new Date(2026, 2, 16));
    expect(getViewChangeTarget(dateUtils, "year", "day", new Date(2026, 0, 1), 1, wed18)).toEqual(wed18);
    // out of the period shown: today, else the period's start, as without one
    expect(getViewChangeTarget(dateUtils, "month", "day", new Date(2026, 3, 1), 1, wed18)).toEqual(
      new Date(2026, 3, 1)
    );
  });

  it("moves the selected day by one view step", () => {
    const wed18 = new Date(2026, 2, 18);
    expect(getNavigationDay(dateUtils, "month", new Date(2026, 2, 1), wed18, 1)).toEqual(new Date(2026, 3, 18));
    expect(getNavigationDay(dateUtils, "week", new Date(2026, 2, 16), wed18, -1)).toEqual(new Date(2026, 2, 11));
    expect(getNavigationDay(dateUtils, "year", new Date(2026, 0, 1), wed18, 1)).toEqual(new Date(2027, 2, 18));
    expect(getNavigationDay(dateUtils, "month", new Date(2026, 2, 1), wed18, 0)).toEqual(new Date(2026, 11, 3));
    // out of the period shown: from the view value
    expect(getNavigationDay(dateUtils, "month", new Date(2026, 5, 1), wed18, 1)).toEqual(new Date(2026, 6, 1));
  });

  it("anchors on today when it is visible", () => {
    expect(getViewChangeTarget(dateUtils, "week", "month", weekOfToday, 1)).toEqual(new Date(2026, 11, 1));
    expect(getViewChangeTarget(dateUtils, "week", "day", weekOfToday, 1)).toEqual(new Date(2026, 11, 3));
    expect(getViewChangeTarget(dateUtils, "month", "week", new Date(2026, 11, 1), 1)).toEqual(weekOfToday);
  });

  it("anchors on the middle of a week that spans two months", () => {
    // 27 Apr – 3 May 2026: Thursday is 30 Apr → April
    expect(getViewChangeTarget(dateUtils, "week", "month", new Date(2026, 3, 27), 1)).toEqual(new Date(2026, 3, 1));
    // 28 Sep – 4 Oct 2026: Thursday is 1 Oct → October
    expect(getViewChangeTarget(dateUtils, "week", "month", new Date(2026, 8, 28), 1)).toEqual(new Date(2026, 9, 1));
  });

  it("opens the month or the week of today from its year, else January", () => {
    const year = new Date(2026, 0, 1);
    expect(getViewChangeTarget(dateUtils, "year", "month", year, 1)).toEqual(new Date(2026, 11, 1));
    expect(getViewChangeTarget(dateUtils, "year", "week", year, 1)).toEqual(weekOfToday);
    expect(getViewChangeTarget(dateUtils, "year", "month", new Date(2025, 0, 1), 1)).toEqual(new Date(2025, 0, 1));
    expect(getViewChangeTarget(dateUtils, "month", "year", new Date(2025, 4, 1), 1)).toEqual(new Date(2025, 0, 1));
  });

  it("keeps the shown day or month otherwise", () => {
    expect(getViewChangeTarget(dateUtils, "day", "week", new Date(2026, 4, 15), 1)).toEqual(new Date(2026, 4, 11));
    expect(getViewChangeTarget(dateUtils, "month", "week", new Date(2026, 4, 1), 1)).toEqual(new Date(2026, 3, 27));
  });
});

describe("events", () => {
  type Item = { id: string; start: Date; end: Date };
  const items: Item[] = [
    { id: "a", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 10, 0) },
    { id: "b", start: new Date(2024, 4, 15, 9, 30), end: new Date(2024, 4, 15, 11, 0) },
    { id: "c", start: new Date(2024, 4, 16, 8, 0), end: new Date(2024, 4, 16, 8, 15) },
  ];
  const resolvers = {
    eventKeyResolver: (item: Item) => item.id,
    eventTimeFrameResolver: (item: Item) => ({ start: item.start, end: item.end }),
  };

  it("builds the event map in timeline minutes", () => {
    const map = buildEventMap(items, resolvers, dateUtils, bounds);
    expect([...map.keys()]).toEqual(["a", "b", "c"]);
    expect(map.get("b")).toMatchObject({ start: 9 * 60 + 30, duration: 90 });

    const hidden = buildEventMap(items, resolvers, dateUtils, { hourMin: 8, hideMinMaxTime: true });
    expect(hidden.get("a")?.start).toBe(60);
  });

  it("falls back to index-based keys", () => {
    const map = buildEventMap(items, { eventTimeFrameResolver: resolvers.eventTimeFrameResolver }, dateUtils, bounds);
    expect([...map.keys()]).toEqual(["1", "2", "3"]);
  });

  it("lays an event starting half an hour into another on it, moved right", () => {
    const map = buildEventMap(items, resolvers, dateUtils, bounds);
    const days = getVisibleDays(dateUtils, "week", new Date(2024, 4, 13));
    const groups = arrangeEventsByDay(map, dateUtils, 24 * 60, days, bounds);
    expect(groups).toHaveLength(7);
    const [a, b] = groups[2].events;
    expect(a.key).toBe("a");
    expect(a.rect).toMatchObject({ x: 0, width: 100 });
    // after a, so drawn on top of it
    expect(b.key).toBe("b");
    expect(b.rect).toMatchObject({ x: 10, width: 90 });
  });

  it("groups events by day sorted by start", () => {
    const map = buildEventMap([...items].reverse(), resolvers, dateUtils, bounds);
    const byDay = groupEventsByDay(map, dateUtils);
    expect(byDay.size).toBe(2);
    const wed = byDay.get(new Date(2024, 4, 15).getTime().toString());
    expect(wed?.map((event) => event.key)).toEqual(["a", "b"]);
  });

  it("lists a multi-day event in every day it covers, first", () => {
    const map = buildEventMap(
      [
        { id: "short", start: new Date(2024, 4, 16, 9), end: new Date(2024, 4, 16, 10) },
        // Wed 22:00 → Fri 00:00: ends at midnight, so not in Friday
        { id: "long", start: new Date(2024, 4, 15, 22), end: new Date(2024, 4, 17) },
      ],
      { eventTimeFrameResolver: ({ start, end }) => ({ start, end }), eventKeyResolver: ({ id }) => id },
      dateUtils,
      bounds
    );
    const byDay = groupEventsByDay(map, dateUtils);
    const day = (date: number) => byDay.get(new Date(2024, 4, date).getTime().toString());
    expect(day(15)?.map(({ key, isStart, isEnd }) => [key, isStart, isEnd])).toEqual([["long", true, false]]);
    expect(day(16)?.map(({ key, isStart, isEnd }) => [key, isStart, isEnd])).toEqual([
      ["long", false, true],
      ["short", true, true],
    ]);
    expect(day(17)).toBeUndefined();
    expect(day(16)?.[0].date).toEqual(new Date(2024, 4, 15, 22));
  });

  it("converts minutes back to dates", () => {
    const [start, end] = getEventTimeFrameFromInfo(dateUtils, WED, { from: 90, duration: 45 });
    expect(start).toEqual(new Date(2024, 4, 15, 1, 30));
    expect(end).toEqual(new Date(2024, 4, 15, 2, 15));
  });

  it("maps timeline positions to day minutes", () => {
    expect(timelineToChangeInfo(60, 30, bounds)).toEqual({ from: 60, duration: 30 });
    expect(timelineToChangeInfo(60, 30, { hourMin: 8, hideMinMaxTime: true })).toEqual({
      from: 9 * 60,
      duration: 30,
    });
    const [from, to] = getTimelineRange(dateUtils, WED, 60, 30, { hourMin: 8, hideMinMaxTime: true });
    expect(from).toEqual(new Date(2024, 4, 15, 9, 0));
    expect(to).toEqual(new Date(2024, 4, 15, 9, 30));
  });
});

describe("timeline", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 4, 15, 9, 5));
  });
  afterEach(() => vi.useRealTimers());

  it("builds hour rows and marks out-of-bounds steps", () => {
    const rows = buildTimeRows(dateUtils, 30, { hourMin: 8, hourMax: 18, hideMinMaxTime: false }, true);
    expect(rows).toHaveLength(24);
    expect(rows[9].time).toBe("09:00");
    expect(buildTimeRows(new DateFnsAdapter({ locale: enUS }), 60, bounds, false)[13].time).toBe("1:00 PM");
    expect(rows[7].steps[0][2]).toBe(true);
    expect(rows[8].steps[0][2]).toBe(false);

    const hidden = buildTimeRows(dateUtils, 30, { hourMin: 8, hourMax: 18, hideMinMaxTime: true }, true);
    expect(hidden.map((row) => row.value)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  });

  it("limits today's editable range to the current time", () => {
    expect(getTimeFrame(dateUtils, new Date(2024, 4, 15), bounds)).toEqual([9 * 60 + 5, 24 * 60]);
    expect(getTimeFrame(dateUtils, new Date(2024, 4, 16), { hourMin: 8, hourMax: 18, hideMinMaxTime: false })).toEqual([
      8 * 60,
      18 * 60,
    ]);
  });

  it("keeps an event moved by dates in the time frame, its edges only (fitsTimeFrameDates)", () => {
    const frame = { hourMin: 8, hourMax: 19, hideMinMaxTime: false };
    const fits = (day: number, from: number, duration: number, allDay?: boolean) =>
      fitsTimeFrameDates(dateUtils, new Date(2024, 4, day), { from, duration, allDay }, frame);
    // Thursday 16: inside, across midnight from 18:00 to 09:00, from 22:00 to 02:00
    expect(fits(16, 10 * 60, 60)).toBe(true);
    expect(fits(16, 18 * 60, 15 * 60)).toBe(true);
    expect(fits(16, 22 * 60, 4 * 60)).toBe(false);
    // ends at 20:00, or at midnight: past the frame of its day
    expect(fits(16, 18 * 60, 2 * 60)).toBe(false);
    expect(fits(16, 18 * 60, 6 * 60)).toBe(false);
    // today from now (09:05) on; a past day is closed, all-day too
    expect(fits(15, 9 * 60, 60)).toBe(false);
    expect(fits(15, 9 * 60 + 15, 60)).toBe(true);
    expect(fits(14, 10 * 60, 60)).toBe(false);
    expect(fits(14, 0, 24 * 60, true)).toBe(false);
    expect(fits(15, 0, 24 * 60, true)).toBe(true);
  });

  it("checks only the edges a change moves, as on the timeline (fitsTimeFrameDates)", () => {
    const frame = { hourMin: 8, hourMax: 19, hideMinMaxTime: false };
    // under way at 09:05: Wednesday 15, 08:30 to 10:00
    const original = { date: new Date(2024, 4, 15, 8, 30), duration: 90 };
    const fits = (from: number, end: number, was?: typeof original) =>
      fitsTimeFrameDates(dateUtils, new Date(2024, 4, 15), { from, duration: end - from }, frame, false, was);
    // stretched to Thursday 12:00: its start, before now, stays where it was
    expect(fits(8 * 60 + 30, 36 * 60, original)).toBe(true);
    expect(fits(8 * 60 + 30, 36 * 60)).toBe(false);
    // its end still keeps to the frame: not before now, nor past 19:00
    expect(fits(8 * 60 + 30, 9 * 60, original)).toBe(false);
    expect(fits(8 * 60 + 30, 44 * 60, original)).toBe(false);
    // moved, its start is checked again
    expect(fits(9 * 60, 10 * 60 + 30, original)).toBe(false);
  });

  it("takes an edge for unmoved though the event's dates have seconds (fitsTimeFrameDates)", () => {
    const frame = { hourMin: 8, hourMax: 19, hideMinMaxTime: false };
    // begun at 08:30:27, under way at 09:05; a change is made to the minute
    const original = { date: new Date(2024, 4, 15, 8, 30, 27), duration: 90 };
    const info = { from: 8 * 60 + 30, duration: 27 * 60 };
    expect(fitsTimeFrameDates(dateUtils, new Date(2024, 4, 15), info, frame, false, original)).toBe(true);
  });

  it("stretches an all-day event under way by its end only (fitsTimeFrameDates)", () => {
    const frame = { hourMin: 8, hourMax: 19, hideMinMaxTime: false };
    const DAY = 24 * 60;
    const fits = (day: number, days: number, was: { date: Date; duration: number }) =>
      fitsTimeFrameDates(dateUtils, new Date(2024, 4, day), { from: 0, duration: days * DAY }, frame, true, was);
    // Tuesday 14 to Thursday 16, today being Wednesday
    const trip = { date: new Date(2024, 4, 14), duration: 3 * DAY };
    expect(fits(14, 5, trip)).toBe(true);
    // its start does not move into the past, nor the whole event
    expect(fits(13, 4, trip)).toBe(false);
    expect(fits(13, 3, trip)).toBe(false);
    // over since Tuesday: it is past
    expect(fits(14, 3, { date: new Date(2024, 4, 14), duration: DAY })).toBe(false);
  });

  it("lets an event be resized where some of it lies in the time frame (canResizeInTimeFrame)", () => {
    const frame = { hourMin: 8, hourMax: 19, hideMinMaxTime: false };
    const canResize = (day: number, hour: number, hours: number, bounds = frame) =>
      canResizeInTimeFrame(
        dateUtils,
        {
          date: new Date(2024, 4, day, hour),
          start: hour * 60 - (bounds.hideMinMaxTime ? 8 * 60 : 0),
          duration: hours * 60,
        },
        bounds
      );
    // Thursday 16: inside, out of the frame, across midnight wholly out of it (22:00–02:00)
    expect(canResize(16, 10, 1)).toBe(true);
    expect(canResize(16, 20, 1)).toBe(false);
    expect(canResize(16, 22, 4)).toBe(false);
    // across midnight, in the frame on its first day (18:00–09:00) or only on its last (22:00–09:00)
    expect(canResize(16, 18, 15)).toBe(true);
    expect(canResize(16, 22, 11)).toBe(true);
    // edges on the frame's end and start, 19:00 to 08:00, or one of them, 22:00 to 08:00: in it
    expect(canResize(16, 19, 13)).toBe(true);
    expect(canResize(16, 22, 10)).toBe(true);
    expect(canResize(16, 19, 1)).toBe(true);
    // the night between them, 22:00 to 07:00: not
    expect(canResize(16, 22, 9)).toBe(false);
    // today from now (09:05) on: an event under way can, one over or in the evening cannot
    expect(canResize(15, 9, 1)).toBe(true);
    expect(canResize(15, 8, 1)).toBe(false);
    expect(canResize(15, 20, 1)).toBe(false);
    // tonight into tomorrow's working hours can; a past day cannot
    expect(canResize(15, 22, 12)).toBe(true);
    expect(canResize(14, 10, 1)).toBe(false);
    // hours out of the frame hidden: the same
    const hidden = { ...frame, hideMinMaxTime: true };
    expect(canResize(16, 10, 1, hidden)).toBe(true);
    expect(canResize(16, 18, 15, hidden)).toBe(true);
    expect(canResize(16, 22, 4, hidden)).toBe(false);
  });

  it("computes and labels the now line", () => {
    expect(getNowOffset(dateUtils, bounds)).toEqual([545, false]);
    expect(getNowOffset(dateUtils, { hourMin: 0, hourMax: 9, hideMinMaxTime: true })).toEqual([540, true]);
    expect(formatNowOffset(dateUtils, 545, bounds)).toBe("09:05");
    expect(formatNowOffset(dateUtils, 65, { hourMin: 8, hideMinMaxTime: true })).toBe("09:05");
    expect(formatNowOffset(new DateFnsAdapter({ locale: enUS }), 545, bounds)).toBe("9:05 AM");
  });
});

describe("now line edge cases", () => {
  afterEach(() => vi.useRealTimers());
  const at = (date: Date) => {
    vi.useFakeTimers();
    vi.setSystemTime(date);
  };

  it("uses the full day when hours outside the time frame are rendered", () => {
    at(new Date(2024, 4, 15, 15, 0));
    expect(getNowOffset(dateUtils, { hourMin: 8, hourMax: 20, hideMinMaxTime: false })).toEqual([900, false]);
  });

  it("clamps to the top and reports off-limits before a hidden hourMin", () => {
    at(new Date(2024, 4, 15, 7, 0));
    expect(getNowOffset(dateUtils, { hourMin: 8, hourMax: 20, hideMinMaxTime: true })).toEqual([0, true]);
  });

  it("clamps to the bottom and reports off-limits after a hidden hourMax", () => {
    at(new Date(2024, 4, 15, 21, 0));
    expect(getNowOffset(dateUtils, { hourMin: 8, hourMax: 20, hideMinMaxTime: true })).toEqual([720, true]);
  });

  it("does not let today's editable range start before the time frame", () => {
    at(new Date(2024, 4, 15, 7, 0));
    expect(getTimeFrame(dateUtils, new Date(2024, 4, 15), { hourMin: 8, hourMax: 20, hideMinMaxTime: false })).toEqual([
      480, 1200,
    ]);
  });

  it("follows the wall clock on daylight saving days", () => {
    const tz = process.env.TZ;
    process.env.TZ = "Europe/Berlin";
    try {
      // 31 March 2024: clocks jump from 02:00 to 03:00 in Berlin
      at(new Date(2024, 2, 31, 12, 0));
      expect(getNowOffset(dateUtils, bounds)).toEqual([720, false]);
    } finally {
      process.env.TZ = tz;
      if (tz === undefined) delete process.env.TZ;
    }
  });
});

describe("grids and labels", () => {
  it("returns the visible days of day and week views", () => {
    expect(getVisibleDays(dateUtils, "day", WED)).toHaveLength(1);
    const week = getVisibleDays(dateUtils, "week", new Date(2024, 4, 13));
    expect(week).toHaveLength(7);
    expect(week[6]).toEqual(new Date(2024, 4, 19));
  });

  it("builds a 6-week month grid starting on startWeek", () => {
    const grid = getMonthGrid(dateUtils, WED, 1);
    expect(grid).toHaveLength(42);
    expect(grid[0]).toEqual(new Date(2024, 3, 29));
    expect(getMonthGrid(dateUtils, WED, 0)[0]).toEqual(new Date(2024, 3, 28));
  });

  it("orders weekday names from startWeek", () => {
    expect(getWeekdayNames(dateUtils, 1)[0]).toBe(dateUtils.weekDayShortName(1));
    expect(getWeekdayNames(dateUtils, 1)[6]).toBe(dateUtils.weekDayShortName(0));
  });

  it("formats the view heading in the adapter's locale", () => {
    // ICU puts thin/no-break spaces around range dashes; compare the words
    const heading = (adapter: DateFnsAdapter, view: "day" | "week" | "month" | "year", date: Date) =>
      getViewHeading(adapter, view, date, 1).replace(/\s+/g, " ");

    expect(heading(dateUtils, "day", WED)).toBe("15 May 2024");
    expect(heading(dateUtils, "week", new Date(2024, 4, 13))).toBe("13 – 19 May 2024");
    expect(heading(dateUtils, "week", new Date(2024, 3, 29))).toBe("29 Apr – 5 May 2024");
    expect(heading(dateUtils, "week", new Date(2024, 11, 30))).toBe("30 Dec 2024 – 5 Jan 2025");
    expect(heading(dateUtils, "month", WED)).toBe("May 2024");
    expect(heading(dateUtils, "year", WED)).toBe("2024");

    const ruAdapter = new DateFnsAdapter({ locale: ru });
    expect(heading(ruAdapter, "day", WED)).toBe("15 мая 2024 г.");
    expect(heading(ruAdapter, "week", new Date(2024, 4, 13))).toBe("13–19 мая 2024 г.");
    expect(heading(ruAdapter, "month", WED)).toBe("май 2024 г.");
    expect(heading(ruAdapter, "year", WED)).toBe("2024");

    expect(heading(new DateFnsAdapter({ locale: enUS }), "week", new Date(2024, 4, 13))).toBe("May 13 – 19, 2024");
    expect(heading(new DateFnsAdapter({ locale: zhCN }), "month", WED)).toBe("2024年5月");
  });

  it("formats a whole moment in the adapter's locale", () => {
    const moment = new Date(2024, 4, 15, 9, 5);
    // ICU may join the date and the time with "at" or a comma: compare the parts
    expect(formatDateTimeLong(dateUtils, moment)).toMatch(/^Wednesday,? 15 May 2024.*09:05$/);
    expect(formatDateTimeLong(new DateFnsAdapter({ locale: ru }), moment)).toMatch(/^среда, 15 мая 2024 г\..*09:05$/);
  });
});

describe("events across midnight", () => {
  type Item = { id: string; start: Date; end: Date };
  const resolvers = {
    eventKeyResolver: (item: Item) => item.id,
    eventTimeFrameResolver: (item: Item) => ({ start: item.start, end: item.end }),
  };
  const MON = new Date(2024, 4, 13);
  const DAY = 24 * 60;
  const resize = (overrides: Partial<Parameters<typeof resizeEventRange>[4]> = {}) => ({
    dayCount: 7,
    bounds,
    timeStep: 15,
    getFrame: (): [number, number] => [0, DAY],
    canEditDay: () => true,
    ...overrides,
  });

  it("converts dates to wall-clock minutes from a day and back", () => {
    expect(toDayMinutes(dateUtils, MON, new Date(2024, 4, 14, 1, 30))).toBe(DAY + 90);
    expect(toDayMinutes(dateUtils, MON, new Date(2024, 4, 12, 23))).toBe(-60);
    expect(fromDayMinutes(dateUtils, MON, DAY + 90)).toEqual(new Date(2024, 4, 14, 1, 30));
    expect(fromDayMinutes(dateUtils, MON, -60)).toEqual(new Date(2024, 4, 12, 23));
  });

  it("keeps a one-day event in one part", () => {
    expect(splitIntoDays(DAY + 600, DAY + 660, 7, bounds)).toEqual([
      { dayIndex: 1, start: 600, duration: 60, isStart: true, isEnd: true },
    ]);
    // an end at midnight still belongs to the start's day
    expect(splitIntoDays(22 * 60, DAY, 7, bounds)).toHaveLength(1);
  });

  it("splits an event into one part per day", () => {
    expect(splitIntoDays(22 * 60, 2 * DAY + 60, 7, bounds)).toEqual([
      { dayIndex: 0, start: 22 * 60, duration: 120, isStart: true, isEnd: false },
      { dayIndex: 1, start: 0, duration: DAY, isStart: false, isEnd: false },
      { dayIndex: 2, start: 0, duration: 60, isStart: false, isEnd: true },
    ]);
  });

  it("cuts parts to the visible days and hours", () => {
    const hidden = { hourMin: 8, hourMax: 20, hideMinMaxTime: true };
    expect(splitIntoDays(-60, 9 * 60, 7, hidden)).toEqual([
      { dayIndex: 0, start: 0, duration: 60, isStart: false, isEnd: true },
    ]);
    expect(splitIntoDays(6 * DAY + 600, 8 * DAY, 7, bounds)).toEqual([
      { dayIndex: 6, start: 600, duration: DAY - 600, isStart: true, isEnd: false },
    ]);
  });

  it("lays out every day of an event", () => {
    const map = buildEventMap(
      [{ id: "x", start: new Date(2024, 4, 13, 22), end: new Date(2024, 4, 14, 2) }],
      resolvers,
      dateUtils,
      bounds
    );
    const groups = arrangeEventsByDay(map, dateUtils, DAY, getVisibleDays(dateUtils, "week", MON), bounds);
    expect(groups[0].events[0]).toMatchObject({ key: "x", start: 22 * 60, duration: 120, isStart: true, isEnd: false });
    expect(groups[1].events[0]).toMatchObject({ key: "x", start: 0, duration: 120, isStart: false, isEnd: true });
    expect(groups[1].events[0].date).toEqual(new Date(2024, 4, 14));
  });

  it("keeps an event from the day before left of one starting at midnight, however long", () => {
    const map = buildEventMap(
      [
        // Tuesday 00:00–03:00, longer than what is left of the night event
        { id: "early", start: new Date(2024, 4, 14), end: new Date(2024, 4, 14, 3) },
        // Monday 22:00 to Tuesday 02:00
        { id: "night", start: new Date(2024, 4, 13, 22), end: new Date(2024, 4, 14, 2) },
      ],
      resolvers,
      dateUtils,
      bounds
    );
    const groups = arrangeEventsByDay(map, dateUtils, DAY, getVisibleDays(dateUtils, "week", MON), bounds);
    const [first, second] = [...groups[1].events].sort((a, b) => a.rect.x - b.rect.x);
    expect([first.key, second.key]).toEqual(["night", "early"]);
  });

  it("drags the bottom edge into a later day", () => {
    // Mon 10:00–11:00, bottom edge to Wed 09:00
    expect(resizeEventRange({ start: 600, end: 660 }, "bottom", 2, 540, resize())).toEqual([600, 2 * DAY + 540]);
    // back before the start: the event keeps one time step
    expect(resizeEventRange({ start: DAY + 600, end: DAY + 660 }, "bottom", 0, 540, resize())).toEqual([
      DAY + 600,
      DAY + 615,
    ]);
  });

  it("keeps a resized edge in the days the event covers without acrossMidnight", () => {
    const within = resize({ acrossMidnight: false });
    // Mon 10:00-11:00: the bottom edge to Wed 09:00 stops at Mon 24:00, the top edge to Sun at 00:00
    expect(resizeEventRange({ start: 600, end: 660 }, "bottom", 2, 540, within)).toEqual([600, DAY]);
    expect(resizeEventRange({ start: DAY + 600, end: DAY + 660 }, "top", 0, 22 * 60, within)).toEqual([DAY, DAY + 660]);
    // in its own day, as before
    expect(resizeEventRange({ start: 600, end: 660 }, "bottom", 0, 900, within)).toEqual([600, 900]);
    // with the hours hidden, the day ends at the last hour shown
    const hidden = resize({
      acrossMidnight: false,
      bounds: { hourMin: 8, hourMax: 19, hideMinMaxTime: true },
      getFrame: () => [0, 11 * 60],
    });
    // ranges are wall-clock minutes: Mon 09:00-10:00 ends at Mon 19:00
    expect(resizeEventRange({ start: 540, end: 600 }, "bottom", 1, 60, hidden)).toEqual([540, 19 * 60]);
    // an event across midnight already keeps its days: Mon 22:00-Tue 02:00, bottom to Wed 05:00
    expect(resizeEventRange({ start: 22 * 60, end: DAY + 120 }, "bottom", 2, 300, within)).toEqual([22 * 60, 2 * DAY]);
  });

  it("counts the days a timed event reaches, and keeps a change to them", () => {
    const at = (d: number, h: number, m = 0) => new Date(2024, 4, d, h, m);
    expect(getEventDayCount(dateUtils, at(13, 10), at(13, 11))).toBe(1);
    // an end at midnight is the day before's
    expect(getEventDayCount(dateUtils, at(13, 22), at(14, 0))).toBe(1);
    expect(getEventDayCount(dateUtils, at(13, 22), at(14, 2))).toBe(2);
    expect(getEventDayCount(dateUtils, at(13, 22), at(15, 0, 30))).toBe(3);

    expect(keepsToDays(dateUtils, at(13, 0), { from: 22 * 60, duration: 120 }, 1)).toBe(true);
    expect(keepsToDays(dateUtils, at(13, 0), { from: 22 * 60, duration: 180 }, 1)).toBe(false);
    expect(keepsToDays(dateUtils, at(13, 0), { from: 22 * 60, duration: 180 }, 2)).toBe(true);
    // all-day: not limited
    expect(keepsToDays(dateUtils, at(13, 0), { from: 0, duration: 3 * DAY, allDay: true }, 1)).toBe(true);
  });

  it("drags the top edge into an earlier day", () => {
    expect(resizeEventRange({ start: DAY + 600, end: DAY + 660 }, "top", 0, 22 * 60, resize())).toEqual([
      22 * 60,
      DAY + 660,
    ]);
  });

  it("ends an event in the next day's time frame when its bottom edge goes past midnight", () => {
    const frame = resize({ getFrame: () => [8 * 60, 19 * 60] });
    // Mon 17:00-18:00, the bottom edge to Tue 03:00: Tue 08:00, where the frame starts
    expect(resizeEventRange({ start: 17 * 60, end: 18 * 60 }, "bottom", 1, 3 * 60, frame)).toEqual([
      17 * 60,
      DAY + 8 * 60,
    ]);
    expect(resizeEventRange({ start: 17 * 60, end: 18 * 60 }, "bottom", 1, 9 * 60, frame)).toEqual([
      17 * 60,
      DAY + 9 * 60,
    ]);
  });

  it("refuses days that cannot be edited", () => {
    const options = resize({ canEditDay: (day) => day !== 1 });
    expect(resizeEventRange({ start: 600, end: 660 }, "bottom", 2, 540, options)).toBeNull();
    expect(resizeEventRange({ start: 600, end: 660 }, "bottom", 0, 720, options)).toEqual([600, 720]);
  });

  it("keeps the edge in the day's time frame", () => {
    const options = resize({ getFrame: () => [8 * 60, DAY] });
    expect(resizeEventRange({ start: DAY + 600, end: DAY + 660 }, "top", 1, 6 * 60, options)).toEqual([
      DAY + 8 * 60,
      DAY + 660,
    ]);
  });

  it("places a moved event inside the time frame, or under the pointer when it follows it", () => {
    const options = resize({ getFrame: () => [8 * 60, 19 * 60], canEditDay: (day) => day !== 2 });
    // grabbed at its start, an hour long, the pointer at 18:30 of Tuesday
    expect(placeEventRange(60, 0, false, 1, 18 * 60 + 30, options)).toEqual({
      range: [DAY + 18 * 60, DAY + 19 * 60],
      valid: true,
    });
    expect(placeEventRange(60, 0, false, 1, 18 * 60 + 30, options, true)).toEqual({
      range: [DAY + 18 * 60 + 30, DAY + 19 * 60 + 30],
      valid: false,
    });
    expect(placeEventRange(60, 0, false, 1, 10 * 60, options, true)).toEqual({
      range: [DAY + 10 * 60, DAY + 11 * 60],
      valid: true,
    });
    // a day that cannot be edited: under the pointer, blocked
    expect(placeEventRange(60, 0, false, 2, 10 * 60, options, true)).toEqual({
      range: [2 * DAY + 10 * 60, 2 * DAY + 11 * 60],
      valid: false,
    });
    // kept inside the timeline
    expect(placeEventRange(60, 0, false, 1, 23 * 60 + 30, options, true).range).toEqual([DAY + 23 * 60, 2 * DAY]);
  });

  it("lets an event across midnight start and end in the time frame, whatever lies between", () => {
    const options = resize({ getFrame: () => [8 * 60, 19 * 60] });
    const place = (length: number, day: number, minute: number, over = options) =>
      placeEventRange(length, 0, true, day, minute, over).valid;
    // Mon 18:00 - Tue 09:00
    expect(place(15 * 60, 0, 18 * 60)).toBe(true);
    // Mon 15:00 - Wed 11:00
    expect(place(44 * 60, 0, 15 * 60)).toBe(true);
    // Mon 22:00 - Tue 02:00: starts after the frame
    expect(place(4 * 60, 0, 22 * 60)).toBe(false);
    // Mon 18:00 - Tue 07:00: ends before it
    expect(place(13 * 60, 0, 18 * 60)).toBe(false);
    // Mon 18:00 - Tue 09:00 over a Tuesday that cannot be edited
    expect(place(15 * 60, 0, 18 * 60, resize({ ...options, canEditDay: (day) => day !== 1 }))).toBe(false);
    // its end out of view is not checked: Sun 18:00 - next Mon 03:00
    expect(place(9 * 60, 6, 18 * 60)).toBe(true);
  });

  it("checks the edges of an event across midnight in the time frame (fitsFrameEdges)", () => {
    const options = resize({ getFrame: () => [8 * 60, 19 * 60] });
    expect(fitsFrameEdges([18 * 60, DAY + 9 * 60], options)).toBe(true);
    // an end at midnight is the day before's 24:00
    expect(fitsFrameEdges([18 * 60, DAY], options)).toBe(false);
    expect(fitsFrameEdges([18 * 60, DAY], resize())).toBe(true);
  });

  it("shows the end's date in the preview label when it is another day", () => {
    expect(formatTimelineRange(dateUtils, new Date(2024, 4, 13, 9), new Date(2024, 4, 13, 10))).not.toContain("14");
    // an end at midnight belongs to the start's day
    expect(formatTimelineRange(dateUtils, new Date(2024, 4, 13, 22), new Date(2024, 4, 14))).not.toContain("14");
    expect(formatTimelineRange(dateUtils, new Date(2024, 4, 13, 22), new Date(2024, 4, 14, 1))).toMatch(
      /13.*22:00 - .*14.*01:00/
    );
  });
});

describe("month week layout", () => {
  type Item = { id: string; start: Date; end: Date };
  const resolvers = {
    eventTimeFrameResolver: ({ start, end }: Item) => ({ start, end }),
    eventKeyResolver: ({ id }: Item) => id,
  };
  // Mon 13 – Sun 19 May 2024
  const week = Array.from({ length: 7 }, (_, idx) => new Date(2024, 4, 13 + idx));
  const at = (date: number, hours = 0) => new Date(2024, 4, date, hours);
  const layout = (items: Item[], maxLanes = 3) =>
    arrangeMonthWeek(buildEventMap(items, resolvers, dateUtils, bounds), dateUtils, week, maxLanes);
  const bars = (items: Item[], maxLanes?: number) =>
    layout(items, maxLanes).bars.map(({ key, column, span, lane, isStart, isEnd }) => ({
      key,
      column,
      span,
      lane,
      isStart,
      isEnd,
    }));

  it("draws a multi-day event as one bar across its days", () => {
    expect(bars([{ id: "conf", start: at(14, 18), end: at(16, 12) }])).toEqual([
      { key: "conf", column: 1, span: 3, lane: 0, isStart: true, isEnd: true },
    ]);
  });

  it("cuts a bar at the week's edges", () => {
    expect(bars([{ id: "trip", start: at(10, 9), end: at(21, 9) }])).toEqual([
      { key: "trip", column: 0, span: 7, lane: 0, isStart: false, isEnd: false },
    ]);
  });

  it("does not reach the day after an end at midnight", () => {
    expect(bars([{ id: "a", start: at(14, 22), end: at(16) }])[0]).toMatchObject({ column: 1, span: 2 });
  });

  it("puts the event keyed first before all, so a drag where it would land is never hidden", () => {
    const items = [
      { id: "trip", start: at(14), end: at(17) },
      { id: "a", start: at(15, 8), end: at(15, 9) },
      { id: "drag", start: at(15, 10), end: at(15, 11) },
    ];
    const events = buildEventMap(items, resolvers, dateUtils, bounds);
    // by default it comes last on its day, past the one lane
    expect(arrangeMonthWeek(events, dateUtils, week, 1).bars.map(({ key }) => key)).toEqual(["trip"]);
    const { bars, hidden } = arrangeMonthWeek(events, dateUtils, week, 1, "drag");
    // trip goes on around it, on the days with room
    expect(bars.map(({ key, column, lane }) => ({ key, column, lane }))).toEqual([
      { key: "drag", column: 2, lane: 0 },
      { key: "trip", column: 1, lane: 0 },
      { key: "trip", column: 3, lane: 0 },
    ]);
    expect(hidden).toEqual([0, 0, 2, 0, 0, 0, 0]);
  });

  it('keeps a moved event across midnight in its lane, out of "+N more" of the day it leaves', () => {
    const items = [
      // Wed 23:00 to Thu 01:00, moved a day on: drawn from Thu 23:00 to Fri 01:00
      { id: "late", start: at(15, 23), end: at(16, 1) },
      { id: "drop", start: at(16, 23), end: at(17, 1) },
      // Thursday is busy
      { id: "a", start: at(16, 9), end: at(16, 10) },
    ];
    const events = buildEventMap(items, resolvers, dateUtils, bounds);
    const { bars, hidden } = arrangeMonthWeek(events, dateUtils, week, 2, "drop", "late");
    expect(bars.map(({ key, lane }) => ({ key, lane }))).toEqual([
      { key: "drop", lane: 0 },
      { key: "late", lane: 1 },
    ]);
    // Thursday's own event is the one in "+1 more"; Wednesday has nothing more
    expect(hidden).toEqual([0, 0, 0, 1, 0, 0, 0]);

    // no lane left for it: it is drawn where it would land, so it is not counted anywhere
    const one = arrangeMonthWeek(events, dateUtils, week, 1, "drop", "late");
    expect(one.bars.map(({ key }) => key)).toEqual(["drop"]);
    expect(one.hidden).toEqual([0, 0, 0, 1, 0, 0, 0]);
  });

  it('draws the days of a bar that has room there, and counts only the others in "+N more"', () => {
    // Thursday 20:00 to Friday 02:00, and Friday 22:00 to Sunday 02:00: they meet on Friday
    const items = [
      { id: "a", start: at(16, 20), end: at(17, 2) },
      { id: "b", start: at(17, 22), end: at(19, 2) },
    ];
    const { bars, hidden } = layout(items, 1);
    expect(
      bars.map(({ key, column, span, lane, isStart, isEnd }) => ({ key, column, span, lane, isStart, isEnd }))
    ).toEqual([
      { key: "a", column: 3, span: 2, lane: 0, isStart: true, isEnd: true },
      // b goes on after Friday, where it is alone
      { key: "b", column: 5, span: 2, lane: 0, isStart: false, isEnd: true },
    ]);
    expect(hidden).toEqual([0, 0, 0, 0, 1, 0, 0]);
  });

  it("splits a bar around a day with no room, each part in the lowest lane free", () => {
    const items = [
      { id: "trip", start: at(14, 9), end: at(18, 9) },
      { id: "x", start: at(13, 9), end: at(13, 10) },
      { id: "y", start: at(16, 9), end: at(16, 10) },
      { id: "z", start: at(16, 11), end: at(16, 12) },
    ];
    const events = buildEventMap(items, resolvers, dateUtils, bounds);
    // y, drawn first, takes Thursday's one lane
    const { bars, hidden } = arrangeMonthWeek(events, dateUtils, week, 1, "y");
    expect(
      bars.map(({ key, column, span, lane, isStart, isEnd }) => ({ key, column, span, lane, isStart, isEnd }))
    ).toEqual([
      { key: "y", column: 3, span: 1, lane: 0, isStart: true, isEnd: true },
      { key: "x", column: 0, span: 1, lane: 0, isStart: true, isEnd: true },
      { key: "trip", column: 1, span: 2, lane: 0, isStart: true, isEnd: false },
      { key: "trip", column: 4, span: 2, lane: 0, isStart: false, isEnd: true },
    ]);
    // Thursday: trip and z
    expect(hidden).toEqual([0, 0, 0, 2, 0, 0, 0]);
  });

  it("puts multi-day bars first and packs the rest into free lanes", () => {
    expect(
      bars([
        { id: "lunch", start: at(14, 12), end: at(14, 13) },
        { id: "conf", start: at(14, 18), end: at(16, 12) },
        { id: "call", start: at(17, 9), end: at(17, 10) },
      ])
    ).toEqual([
      { key: "conf", column: 1, span: 3, lane: 0, isStart: true, isEnd: true },
      { key: "lunch", column: 1, span: 1, lane: 1, isStart: true, isEnd: true },
      { key: "call", column: 4, span: 1, lane: 0, isStart: true, isEnd: true },
    ]);
  });

  it("counts the events that do not fit per day", () => {
    const items = Array.from({ length: 4 }, (_, idx) => ({
      id: `e${idx}`,
      start: at(15, 9 + idx),
      end: at(15, 10 + idx),
    }));
    items.push({ id: "long", start: at(13, 9), end: at(16, 9) });
    const { bars: visible, hidden } = layout(items, 3);
    expect(visible.map(({ key }) => key)).toEqual(["long", "e0", "e1"]);
    expect(hidden).toEqual([0, 0, 2, 0, 0, 0, 0]);
  });
});

describe("all-day events", () => {
  type Item = { id: string; start: Date; end: Date; allDay?: boolean };
  const resolvers = {
    eventTimeFrameResolver: ({ start, end }: Item) => ({ start, end }),
    eventKeyResolver: ({ id }: Item) => id,
    eventAllDayResolver: ({ allDay }: Item) => allDay ?? false,
  };
  // Mon 13 – Sun 19 May 2024
  const week = Array.from({ length: 7 }, (_, idx) => new Date(2024, 4, 13 + idx));
  const at = (date: number, hours = 0) => new Date(2024, 4, date, hours);
  const map = (items: Item[]) => buildEventMap(items, resolvers, dateUtils, bounds);
  const bars = (layout: { bars: { key: string | number; column: number; span: number; lane: number }[] }) =>
    layout.bars.map(({ key, column, span, lane }) => ({ key, column, span, lane }));

  // 15–17 May: the end is the midnight after the last day
  const offsite: Item = { id: "offsite", start: at(15), end: at(18), allDay: true };
  const meeting: Item = { id: "meeting", start: at(15, 9), end: at(15, 10) };

  it("marks the events the resolver names, and none without one", () => {
    expect(map([offsite, meeting]).get("offsite")?.allDay).toBe(true);
    expect(map([offsite, meeting]).get("meeting")?.allDay).toBe(false);
    const { eventAllDayResolver: _, ...plain } = resolvers;
    expect(buildEventMap([offsite], plain, dateUtils, bounds).get("offsite")?.allDay).toBe(false);
  });

  it("isWholeDays: from a midnight to a later one", () => {
    expect(isWholeDays(dateUtils, at(15), at(18))).toBe(true);
    expect(isWholeDays(dateUtils, at(15), at(16))).toBe(true);
    expect(isWholeDays(dateUtils, at(15), at(15))).toBe(false);
    expect(isWholeDays(dateUtils, at(15), at(15, 23))).toBe(false);
    expect(isWholeDays(dateUtils, at(15, 9), at(16))).toBe(false);
  });

  it("keeps all-day events off the timeline", () => {
    const groups = arrangeEventsByDay(map([offsite, meeting]), dateUtils, 24 * 60, week, bounds);
    expect(groups.map(({ events }) => events.map(({ key }) => key))).toEqual([[], [], ["meeting"], [], [], [], []]);
  });

  it("lays the row above the timeline with all-day events only, to the day before the end", () => {
    const layout = arrangeAllDayRow(map([offsite, meeting]), dateUtils, week, 3);
    expect(bars(layout)).toEqual([{ key: "offsite", column: 2, span: 3, lane: 0 }]);
    expect(layout.hidden).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("cuts the row to the day of a day view", () => {
    const [bar] = arrangeAllDayRow(map([offsite]), dateUtils, [at(16)], 3).bars;
    expect(bar).toMatchObject({ column: 0, span: 1, isStart: false, isEnd: false });
  });

  it("counts the all-day events that do not fit per day", () => {
    const items = ["a", "b", "c"].map((id) => ({ id, start: at(14), end: at(15), allDay: true }));
    const { bars: visible, hidden } = arrangeAllDayRow(map(items), dateUtils, week, 2);
    expect(visible.map(({ key }) => key)).toEqual(["a", "b"]);
    expect(hidden).toEqual([0, 1, 0, 0, 0, 0, 0]);
  });

  it("collapses another event in place of the one kept, and leaves the order where all fit", () => {
    const items = ["a", "b", "c"].map((id) => ({ id, start: at(14), end: at(15), allDay: true }));
    const keys = (lanes: number, kept?: string) =>
      arrangeAllDayRow(map(items), dateUtils, week, lanes, kept === undefined ? undefined : { key: kept }).bars.map(
        ({ key }) => key
      );
    expect(keys(2, "c")).toEqual(["c", "a"]);
    expect(keys(2, "b")).toEqual(["a", "b"]);
    expect(keys(3, "c")).toEqual(["a", "b", "c"]);
    const month = arrangeMonthWeek(map(items), dateUtils, week, 2, undefined, undefined, { key: "c" });
    expect(month.bars.map(({ key }) => key)).toEqual(["c", "a"]);
    expect(month.hidden).toEqual([0, 1, 0, 0, 0, 0, 0]);
  });

  it("keeps a stretched event in its lane, the others making way", () => {
    const row = (start: number, kept?: KeptEvent) => {
      const items = [
        { id: "a", start: at(13), end: at(15), allDay: true },
        { id: "b", start: at(14), end: at(18), allDay: true },
        { id: "c", start: at(start), end: at(18), allDay: true },
      ];
      const { bars } = arrangeAllDayRow(map(items), dateUtils, week, 3, kept);
      return bars.find(({ key }) => key === "c");
    };
    expect(row(15)).toMatchObject({ lane: 0, column: 2, span: 3 });
    expect(row(14)).toMatchObject({ lane: 2 });
    const pinned = { key: "c", lane: 0, weeks: [] };
    expect(row(14, getKeptEvent(0, "c", undefined, pinned))).toMatchObject({ lane: 0, column: 1, span: 4 });
    // changed, it stays there
    expect(row(14, getKeptEvent(0, undefined, "c", pinned))).toMatchObject({ lane: 0 });
    // with nothing above: only while it is stretched
    const low = { key: "c", lane: 2, weeks: [] };
    expect(row(15, getKeptEvent(0, "c", undefined, low))).toMatchObject({ lane: 2 });
    expect(row(15, getKeptEvent(0, undefined, "c", low))).toMatchObject({ lane: 0 });
    // another event changed since
    expect(getKeptEvent(0, undefined, "b", pinned)).toEqual({ key: "b" });
  });

  it("resolveEventChange: whole days for an all-day event, the time of day for another", () => {
    const toAllDay = resolveEventChange(dateUtils, at(16, 9), { from: 0, duration: 3 * 24 * 60, allDay: true });
    expect(toAllDay).toEqual({ start: at(16), end: at(19), allDay: true });

    // an all-day event moved by days stays all-day without saying so
    const moved = resolveEventChange(dateUtils, at(17), { from: 0, duration: 24 * 60 }, true);
    expect(moved).toEqual({ start: at(17), end: at(18), allDay: true });

    // dropped on the timeline, it becomes an hour at the row it was dropped on
    const timed = resolveEventChange(dateUtils, at(16), { from: 10 * 60, duration: 60, allDay: false }, true);
    expect(timed).toEqual({ start: at(16, 10), end: at(16, 11), allDay: false });

    // at least one day, and days rounded: elapsed minutes across a clock change
    expect(resolveEventChange(dateUtils, at(16), { from: 0, duration: 30, allDay: true }).end).toEqual(at(17));
    expect(resolveEventChange(dateUtils, at(16), { from: 0, duration: 2 * 24 * 60 - 60, allDay: true }).end).toEqual(
      at(18)
    );
  });

  it("dropInAllDayRow: moves an all-day event by days, makes another all-day over its days", () => {
    const allDay = { date: at(15), duration: 3 * 24 * 60, allDay: true };
    // grabbed by its second day, dropped two days later
    expect(dropInAllDayRow(dateUtils, allDay, at(16), at(18))).toEqual({
      date: at(17),
      info: { from: 0, duration: 3 * 24 * 60, allDay: true },
    });
    expect(dropInAllDayRow(dateUtils, allDay, at(16), at(16, 9))).toBeNull();

    // a meeting: one day; an event from 22:00 to 02:00: the two days it touches
    const meeting = { date: at(15, 9), duration: 60, allDay: false };
    expect(dropInAllDayRow(dateUtils, meeting, at(15), at(17))).toEqual({
      date: at(17),
      info: { from: 0, duration: 24 * 60, allDay: true },
    });
    const night = { date: at(15, 22), duration: 4 * 60, allDay: false };
    expect(dropInAllDayRow(dateUtils, night, at(15), at(15))?.info.duration).toBe(2 * 24 * 60);
  });

  it("puts all-day events first in a month week and in a day", () => {
    const trip: Item = { id: "trip", start: at(15, 18), end: at(17, 12) };
    const holiday: Item = { id: "holiday", start: at(15), end: at(16), allDay: true };
    const events = map([meeting, trip, holiday]);
    expect(bars(arrangeMonthWeek(events, dateUtils, week, 3)).map(({ key }) => key)).toEqual([
      "holiday",
      "trip",
      "meeting",
    ]);
    const day = groupEventsByDay(events, dateUtils).get(getDayKey(dateUtils, at(15)));
    expect(day?.map(({ key }) => key)).toEqual(["holiday", "trip", "meeting"]);
  });
});

describe("resizing an event by days", () => {
  const conf = { date: new Date(2024, 4, 14, 18), duration: (2 * 24 - 6) * 60 }; // → 16 May 12:00
  const range = (result: ReturnType<typeof resizeEventDays<Date>>) => {
    if (!result) return null;
    const [start, end] = getEventTimeFrameFromInfo(dateUtils, result.date, result.info);
    return [start, end];
  };

  it("moves the last day and keeps the end time", () => {
    expect(range(resizeEventDays(dateUtils, conf, "end", new Date(2024, 4, 18)))).toEqual([
      new Date(2024, 4, 14, 18),
      new Date(2024, 4, 18, 12),
    ]);
  });

  it("moves the first day and keeps the start time", () => {
    expect(range(resizeEventDays(dateUtils, conf, "start", new Date(2024, 4, 12)))).toEqual([
      new Date(2024, 4, 12, 18),
      new Date(2024, 4, 16, 12),
    ]);
  });

  it("stretches a one-day event into later days", () => {
    const lunch = { date: new Date(2024, 4, 14, 12), duration: 60 };
    expect(range(resizeEventDays(dateUtils, lunch, "end", new Date(2024, 4, 16)))).toEqual([
      new Date(2024, 4, 14, 12),
      new Date(2024, 4, 16, 13),
    ]);
  });

  it("keeps an end at midnight at midnight", () => {
    const allDay = { date: new Date(2024, 4, 14), duration: 24 * 60 };
    expect(range(resizeEventDays(dateUtils, allDay, "end", new Date(2024, 4, 15)))).toEqual([
      new Date(2024, 4, 14),
      new Date(2024, 4, 16),
    ]);
  });

  it("does not let an edge pass the other one", () => {
    expect(range(resizeEventDays(dateUtils, conf, "start", new Date(2024, 4, 20)))).toEqual([
      new Date(2024, 4, 16, 11),
      new Date(2024, 4, 16, 12),
    ]);
    expect(range(resizeEventDays(dateUtils, conf, "end", new Date(2024, 4, 10)))).toEqual([
      new Date(2024, 4, 14, 18),
      new Date(2024, 4, 14, 19),
    ]);
  });

  it("counts the days by the calendar as the clocks go back", () => {
    const berlin = new LuxonAdapter({ timeZone: "Europe/Berlin" });
    const on = (day: number) => berlin.parseISO(`2024-10-${day}T00:00`);
    // Saturday and Sunday 26 and 27 October: 49 hours
    const weekend = { date: on(26), duration: berlin.getDifferenceInMinutes(on(28), on(26)) };
    expect(resizeEventDays(berlin, weekend, "end", on(27))).toBeNull();
    expect(resizeEventDays(berlin, weekend, "start", on(26))).toBeNull();
    const ends = (day: number, edge: "start" | "end" = "end") => {
      const change = resizeEventDays(berlin, weekend, edge, on(day));
      if (!change) return null;
      const { start, end } = resolveEventChange(berlin, change.date, change.info, true);
      return [start, end].map((date) => berlin.toISO(date).slice(0, 10));
    };
    expect(ends(28)).toEqual(["2024-10-26", "2024-10-29"]);
    expect(ends(26)).toEqual(["2024-10-26", "2024-10-27"]);
    expect(ends(27, "start")).toEqual(["2024-10-27", "2024-10-28"]);

    // at a time of day, the time stays
    const shift = {
      date: berlin.parseISO("2024-10-26T22:00"),
      duration: berlin.getDifferenceInMinutes(berlin.parseISO("2024-10-27T06:00"), berlin.parseISO("2024-10-26T22:00")),
    };
    const longer = resizeEventDays(berlin, shift, "end", on(28));
    if (!longer) throw new Error("The end did not move");
    expect(berlin.toISO(resolveEventChange(berlin, longer.date, longer.info).end)).toBe("2024-10-28T06:00:00+01:00");
  });

  it("returns null when nothing changes", () => {
    expect(resizeEventDays(dateUtils, conf, "end", new Date(2024, 4, 16))).toBeNull();
  });
});

describe("getMonthLaneCount", () => {
  it("fits as many lanes as the row's height holds, up to the limit", () => {
    // 38 + 2 + 18 + 2 = 60 for the day number and "+N more" rows, 22 per lane
    expect(getMonthLaneCount(126, 3)).toBe(3);
    expect(getMonthLaneCount(125, 3)).toBe(2);
    expect(getMonthLaneCount(96, 3)).toBe(1);
    expect(getMonthLaneCount(400, 3)).toBe(3);
    expect(getMonthLaneCount(40, 3)).toBe(0);
  });
});

describe("resolveView", () => {
  it("keeps an available view", () => {
    expect(resolveView(ALL_VIEWS, "month")).toBe("month");
    expect(resolveView(["day", "month"], "day")).toBe("day");
  });

  it("falls back to week, then to the first view", () => {
    expect(resolveView(ALL_VIEWS, undefined)).toBe("week");
    expect(resolveView(["day", "week"], "month")).toBe("week");
    expect(resolveView(["month", "day"], "week")).toBe("month");
  });

  it("refuses an empty list", () => {
    expect(() => resolveView([], "week")).toThrow("at least one view");
  });
});

describe("getViewTimeOptions", () => {
  it("takes the view's own options, else the defaults", () => {
    const views = { day: { timeStep: 60, hourHeight: 36, hideMinMaxTime: true }, week: {}, month: { timeStep: 30 } };
    const defaults = { timeStep: 15, hourHeight: 60, hideMinMaxTime: false };
    expect(getViewTimeOptions("day", views, "narrow")).toEqual(views.day);
    expect(getViewTimeOptions("week", views, "regular")).toEqual(defaults);
    expect(getViewTimeOptions("week", views, "compact")).toEqual({ ...defaults, hourHeight: 44 });
    expect(getViewTimeOptions("month", views, "regular")).toEqual({ ...defaults, timeStep: 30 });
    // the agenda has no step of its own
    expect(getViewTimeOptions("agenda", { day: { timeStep: 20 }, week: { timeStep: 30 } }, "regular").timeStep).toBe(
      20
    );
    expect(getViewTimeOptions("agenda", { week: { timeStep: 30 } }, "regular").timeStep).toBe(30);
    expect(getViewTimeOptions("year", views, "regular")).toEqual(defaults);
    expect(getViewTimeOptions("week", {}, "regular")).toEqual(defaults);
  });
});

describe("getViewList", () => {
  it("lists the views given in the order of the tabs, the same list for the same views", () => {
    const list = getViewList((view) => ["month", "week"].includes(view));
    expect(list).toEqual(["week", "month"]);
    expect(getViewList((view) => view === "month" || view === "week")).toBe(list);
    expect(Object.isFrozen(list)).toBe(true);
  });
});

describe("year view", () => {
  it("lists the first day of each month of the year", () => {
    const months = getYearMonths(dateUtils, WED);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual(new Date(2024, 0, 1));
    expect(months[11]).toEqual(new Date(2024, 11, 1));
  });

  it("names a month standing alone, capitalized", () => {
    expect(formatMonthName(dateUtils, WED)).toBe("May");
    expect(formatMonthName(new DateFnsAdapter({ locale: ru }), WED)).toBe("Май");
  });

  it("focuses today in its year, else 1 January", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 4, 20, 10));
    expect(getYearFocusDay(dateUtils, new Date(2024, 0, 1))).toEqual(new Date(2024, 4, 20));
    expect(getYearFocusDay(dateUtils, new Date(2025, 0, 1))).toEqual(new Date(2025, 0, 1));
    vi.useRealTimers();
  });

  it("opens a clicked day in the day view, else the week, else the month", () => {
    expect(getYearDayTarget(ALL_VIEWS)).toBe("day");
    expect(getYearDayTarget(["week", "month", "year"])).toBe("week");
    expect(getYearDayTarget(["month", "year"])).toBe("month");
    expect(getYearDayTarget(["year"])).toBeUndefined();
  });

  it("opens a date in a view of a shorter period", () => {
    expect(getDayTarget(ALL_VIEWS, "month")).toBe("day");
    expect(getDayTarget(["week", "month"], "month")).toBe("week");
    expect(getDayTarget(ALL_VIEWS, "week")).toBe("day");
    expect(getDayTarget(["week", "month"], "week")).toBeUndefined();
    expect(getDayTarget(ALL_VIEWS, "day")).toBeUndefined();
  });
});

describe("event previews", () => {
  const MON = new Date(2024, 4, 13);
  const DAY = 24 * 60;
  const meeting = { date: new Date(2024, 4, 14, 9), duration: 90, allDay: false };

  it("gives an event's start and end, whole days for an all-day one", () => {
    expect(getEventPreview(dateUtils, meeting)).toEqual({
      start: new Date(2024, 4, 14, 9),
      end: new Date(2024, 4, 14, 10, 30),
      allDay: false,
    });
    expect(getEventPreview(dateUtils, { date: new Date(2024, 4, 14), duration: 2 * DAY, allDay: true })).toEqual({
      start: new Date(2024, 4, 14),
      end: new Date(2024, 4, 16),
      allDay: true,
    });
  });

  it("gives a preview only to an event a gesture changed", () => {
    expect(getChangedEventPreview(dateUtils, meeting, meeting)).toBeUndefined();
    expect(getChangedEventPreview(dateUtils, { ...meeting }, meeting)).toBeUndefined();
    expect(getChangedEventPreview(dateUtils, { ...meeting, duration: 60 }, meeting)).toMatchObject({
      end: new Date(2024, 4, 14, 10),
    });
    expect(getChangedEventPreview(dateUtils, undefined, meeting)).toBeUndefined();
  });

  it("reads a range of the timeline, across midnight too", () => {
    expect(getRangePreview(dateUtils, MON, [DAY + 22 * 60, 2 * DAY + 2 * 60])).toEqual({
      start: new Date(2024, 4, 14, 22),
      end: new Date(2024, 4, 15, 2),
      allDay: false,
    });
  });

  it("moves an event by the days it was dragged, by whichever day it was grabbed", () => {
    // a two-day event grabbed by its second day, dropped two days later
    const event = { date: new Date(2024, 4, 14, 22), duration: 4 * 60 };
    expect(moveToDay(dateUtils, event, new Date(2024, 4, 15), new Date(2024, 4, 17))).toEqual({
      date: new Date(2024, 4, 16),
      info: { from: 22 * 60, duration: 4 * 60 },
    });
    expect(moveToDay(dateUtils, event, new Date(2024, 4, 15), new Date(2024, 4, 15))).toBeNull();
  });
});

describe("canCoverDates", () => {
  const WED = new Date(2024, 4, 15);
  const isWed = (day: Date) => day.getDate() === 15;
  const DAY = 24 * 60;

  it("checks every day an event would reach", () => {
    // all-day Tue–Thu, over the disabled Wednesday
    expect(
      canCoverDates(dateUtils, new Date(2024, 4, 14), { from: 0, duration: 3 * DAY, allDay: true }, (d) => !isWed(d))
    ).toBe(false);
    expect(
      canCoverDates(dateUtils, new Date(2024, 4, 16), { from: 0, duration: 3 * DAY, allDay: true }, (d) => !isWed(d))
    ).toBe(true);
    // 22:00 Tue – 02:00 Wed
    expect(
      canCoverDates(dateUtils, new Date(2024, 4, 14), { from: 22 * 60, duration: 240, allDay: false }, (d) => !isWed(d))
    ).toBe(false);
  });

  it("leaves out the day an event ends at the midnight of", () => {
    expect(
      canCoverDates(dateUtils, new Date(2024, 4, 14), { from: 22 * 60, duration: 120, allDay: false }, (d) => !isWed(d))
    ).toBe(true);
    expect(canCoverDates(dateUtils, WED, { from: 0, duration: DAY, allDay: true }, (d) => !isWed(d))).toBe(false);
  });
});

describe("getMonthNewEventInfo", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const at = (hours: number, minutes: number) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, hours, minutes));
  };

  it("starts an hour long event at the next time step from now", () => {
    at(9, 54);
    expect(getMonthNewEventInfo(dateUtils, undefined, 15)).toEqual({ from: 10 * 60, duration: 60 });
    expect(getMonthNewEventInfo(dateUtils, undefined, 30)).toEqual({ from: 10 * 60, duration: 60 });
    at(9, 45);
    expect(getMonthNewEventInfo(dateUtils, undefined, 15)).toEqual({ from: 9 * 60 + 45, duration: 60 });
  });

  it("keeps to the minute without a time step", () => {
    at(9, 54);
    expect(getMonthNewEventInfo(dateUtils)).toEqual({ from: 9 * 60 + 54, duration: 60 });
  });

  it("stays on the day, and in a time frame", () => {
    at(23, 55);
    expect(getMonthNewEventInfo(dateUtils, undefined, 15)).toEqual({ from: 23 * 60 + 45, duration: 60 });
    at(6, 10);
    expect(getMonthNewEventInfo(dateUtils, { hourMin: 8, hourMax: 19 }, 15)).toEqual({ from: 8 * 60, duration: 60 });
  });
});

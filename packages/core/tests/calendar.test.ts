import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The reference adapter, imported from source: core itself has no date library.
import { DateFnsAdapter } from "../../adapters/date-fns/src";
import {
  arrangeEventsByDay,
  buildEventMap,
  buildTimeRows,
  formatNowOffset,
  getEventTimeFrameFromInfo,
  getMonthGrid,
  getNavigationTarget,
  getNowOffset,
  getTimeFrame,
  getTimelineRange,
  getViewHeading,
  getVisibleDays,
  getWeekdayNames,
  groupEventsByDay,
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
  });

  it("navigates by one view step", () => {
    expect(getNavigationTarget(dateUtils, "day", WED, 1, 1)).toEqual(new Date(2024, 4, 16, 10, 30));
    expect(getNavigationTarget(dateUtils, "week", WED, -1, 1)).toEqual(new Date(2024, 4, 6));
    expect(getNavigationTarget(dateUtils, "month", WED, 1, 1)).toEqual(new Date(2024, 5, 1));
    expect(getNavigationTarget(dateUtils, "week", WED, 0, 1)).toEqual(new Date(2024, 4, 13));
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

  it("lays out overlapping events side by side", () => {
    const map = buildEventMap(items, resolvers, dateUtils, bounds);
    const groups = arrangeEventsByDay(map, dateUtils, 24 * 60);
    expect(groups).toHaveLength(2);
    const [a, b] = groups[0].events;
    expect(a.rect.width + b.rect.width).toBeCloseTo(100);
    expect(a.rect.x).not.toBe(b.rect.x);
  });

  it("groups events by day sorted by start", () => {
    const map = buildEventMap([...items].reverse(), resolvers, dateUtils, bounds);
    const byDay = groupEventsByDay(map, dateUtils);
    expect(byDay.size).toBe(2);
    const wed = byDay.get(new Date(2024, 4, 15).getTime().toString());
    expect(wed?.map((event) => event.key)).toEqual(["a", "b"]);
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
    const rows = buildTimeRows(30, { hourMin: 8, hourMax: 18, hideMinMaxTime: false }, true);
    expect(rows).toHaveLength(24);
    expect(rows[9].time).toBe("09:00");
    expect(rows[7].steps[0][2]).toBe(true);
    expect(rows[8].steps[0][2]).toBe(false);

    const hidden = buildTimeRows(30, { hourMin: 8, hourMax: 18, hideMinMaxTime: true }, true);
    expect(hidden.map((row) => row.value)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  });

  it("limits today's editable range to the current time", () => {
    expect(getTimeFrame(dateUtils, new Date(2024, 4, 15), bounds)).toEqual([9 * 60 + 5, 24 * 60]);
    expect(getTimeFrame(dateUtils, new Date(2024, 4, 16), { hourMin: 8, hourMax: 18, hideMinMaxTime: false })).toEqual([
      8 * 60,
      18 * 60,
    ]);
  });

  it("computes and labels the now line", () => {
    expect(getNowOffset(dateUtils, bounds)).toEqual([545, false]);
    expect(getNowOffset(dateUtils, { hourMin: 0, hourMax: 9, hideMinMaxTime: false })).toEqual([540, true]);
    expect(formatNowOffset(545, bounds)).toBe("9:05");
    expect(formatNowOffset(65, { hourMin: 8, hideMinMaxTime: true })).toBe("9:05");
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

  it("formats the view heading", () => {
    expect(getViewHeading(dateUtils, "day", WED, 1)).toBe("15 May 2024");
    expect(getViewHeading(dateUtils, "week", new Date(2024, 4, 13), 1)).toBe("13 - 19 May, 2024");
    expect(getViewHeading(dateUtils, "month", WED, 1)).toBe("May 2024");
  });
});

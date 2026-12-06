import { describe, expect, it } from "vitest";

import {
  arrangeEventsByDay,
  arrangeMonthWeek,
  buildEventMap,
  buildTimeRows,
  formatTimelineRange,
  getEventTimeFrameFromInfo,
  getTimelineRange,
  getMonthGrid,
  getNavigationTarget,
  getViewChangeTarget,
  getViewHeading,
  getVisibleDays,
  groupEventsByDay,
  getDayKey,
  normalizeViewValue,
  resizeEventDays,
  transferDay,
} from "@weekwise/core";

import { TemporalAdapter } from "../src";

/** The calendar's own logic, run on Temporal dates: nothing in it may read a date itself. */
describe("calendar logic with Temporal dates", () => {
  const TZ = "America/New_York";
  const dateUtils = new TemporalAdapter({ timeZone: TZ });
  const at = (month: number, day: number, hour = 0, minute = 0) =>
    Temporal.ZonedDateTime.from({ year: 2024, month, day, hour, minute, timeZone: TZ });
  const bounds = { hourMin: 0, hourMax: 24, hideMinMaxTime: false };

  type Item = { id: string; start: Temporal.ZonedDateTime; end: Temporal.ZonedDateTime };
  const resolvers = {
    eventTimeFrameResolver: (item: Item) => ({ start: item.start, end: item.end }),
    eventKeyResolver: (item: Item) => item.id,
  };

  it("navigates and aligns view values", () => {
    const week = normalizeViewValue(dateUtils, "week", at(5, 15, 14), 1);
    expect(week.toString()).toBe("2024-05-13T00:00:00-04:00[America/New_York]");
    expect(getNavigationTarget(dateUtils, "week", week, 1, 1).equals(at(5, 20))).toBe(true);
    expect(getViewChangeTarget(dateUtils, "week", "month", week, 1).equals(at(5, 1))).toBe(true);
    expect(getMonthGrid(dateUtils, at(5, 1), 1)[0]?.equals(at(4, 29))).toBe(true);
  });

  it("keeps the day of a view value when the time zone changes", () => {
    const berlin = dateUtils.withTimeZone("Europe/Berlin");
    // midnight in Berlin is still the evening before in New York
    const monday = Temporal.ZonedDateTime.from({ year: 2024, month: 5, day: 13, timeZone: "Europe/Berlin" });
    expect(transferDay(berlin, dateUtils, monday).equals(at(5, 13))).toBe(true);
    expect(transferDay(dateUtils, berlin, at(5, 31, 23)).equals(berlin.getStartOfDay("2024-05-31"))).toBe(true);
  });

  it("lays out events that cross midnight in every day they cover", () => {
    const items: Item[] = [
      { id: "night", start: at(5, 13, 22), end: at(5, 14, 2) },
      { id: "day", start: at(5, 14, 9), end: at(5, 14, 10, 30) },
    ];
    const eventMap = buildEventMap(items, resolvers, dateUtils, bounds);
    const days = getVisibleDays(dateUtils, "week", at(5, 13));
    const groups = arrangeEventsByDay(eventMap, dateUtils, 24 * 60, days, { ...bounds });

    expect(groups[0]?.events.map(({ key, start, duration }) => [key, start, duration])).toEqual([
      ["night", 22 * 60, 120],
    ]);
    expect(groups[1]?.events.map(({ key, start, duration }) => [key, start, duration])).toEqual([
      ["night", 0, 120],
      ["day", 9 * 60, 90],
    ]);

    const byDay = groupEventsByDay(eventMap, dateUtils);
    expect(byDay.get(getDayKey(dateUtils, at(5, 14)))?.map(({ key }) => key)).toEqual(["night", "day"]);
    const { bars } = arrangeMonthWeek(eventMap, dateUtils, days, 3);
    expect(bars.map(({ key, column, span }) => [key, column, span])).toEqual([
      ["night", 0, 2],
      ["day", 1, 1],
    ]);
  });

  it("turns changes in minutes into Temporal dates", () => {
    const [start, end] = getEventTimeFrameFromInfo(dateUtils, at(5, 15), { from: 9 * 60 + 30, duration: 90 });
    expect(start.toString()).toBe("2024-05-15T09:30:00-04:00[America/New_York]");
    expect(end.equals(at(5, 15, 11))).toBe(true);

    const result = resizeEventDays(dateUtils, { date: at(5, 14, 18), duration: 120 }, "end", at(5, 16));
    expect(result?.info).toEqual({ from: 18 * 60, duration: 2 * 24 * 60 + 120 });
  });

  it("formats labels and headings in the adapter's zone", () => {
    expect(buildTimeRows(dateUtils, 30, bounds, false)[9]?.time).toBe("09:00");
    expect(formatTimelineRange(dateUtils, at(5, 13, 22), at(5, 14, 1))).toBe("13/05/2024, 22:00 - 14/05/2024, 01:00");
    expect(formatTimelineRange(dateUtils, at(5, 13, 9), at(5, 13, 10))).toBe("13/05/2024, 09:00 - 10:00");
    // 23:00 in New York is already the next day in UTC
    expect(getViewHeading(dateUtils, "day", at(5, 13, 23), 1)).toBe("13 May 2024");
    // ICU puts thin spaces around the dash of a range
    expect(getViewHeading(dateUtils, "week", at(5, 13), 1).replace(/\s/g, " ")).toBe("13 – 19 May 2024");
    expect(getViewHeading(dateUtils, "month", at(5, 31, 23), 1)).toBe("May 2024");
  });

  it("keeps a day 24 wall-clock hours long on daylight saving days", () => {
    // clocks go forward on 10 March 2024 in New York
    const items: Item[] = [{ id: "e", start: at(3, 10, 9), end: at(3, 10, 10) }];
    const eventMap = buildEventMap(items, resolvers, dateUtils, bounds);
    const [day] = arrangeEventsByDay(eventMap, dateUtils, 24 * 60, [at(3, 10)], bounds);
    expect(day?.events[0]?.start).toBe(9 * 60);
  });

  it("reports a drop at the wall-clock time of its row on daylight saving days", () => {
    // 10 March 2024: clocks go forward, 3 November: back; 08:00 is 7 or 9 hours after midnight
    for (const [month, day] of [
      [3, 10],
      [11, 3],
    ] as const) {
      const [start, end] = getEventTimeFrameFromInfo(dateUtils, at(month, day), { from: 8 * 60, duration: 60 });
      expect(start.equals(at(month, day, 8))).toBe(true);
      expect(end.equals(at(month, day, 9))).toBe(true);
      // the preview label reads what the drop reports
      const [from, to] = getTimelineRange(dateUtils, at(month, day), 8 * 60, 60, bounds);
      expect(from.equals(start) && to.equals(end)).toBe(true);
      // and an event dropped there is drawn at the same row
      const eventMap = buildEventMap([{ id: "e", start, end }], resolvers, dateUtils, bounds);
      const [column] = arrangeEventsByDay(eventMap, dateUtils, 24 * 60, [at(month, day)], bounds);
      expect(column?.events[0]?.start).toBe(8 * 60);
    }
  });

  it("keeps the duration in elapsed time across the change", () => {
    // 2 hours from 01:00 on 10 March read 01:00–04:00: the layout draws 120 minutes
    const [start, end] = getEventTimeFrameFromInfo(dateUtils, at(3, 10), { from: 60, duration: 120 });
    expect(start.equals(at(3, 10, 1))).toBe(true);
    expect(end.equals(at(3, 10, 4))).toBe(true);
  });
});

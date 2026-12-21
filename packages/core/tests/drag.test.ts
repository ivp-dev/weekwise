import { describe, expect, it, vi } from "vitest";

// The reference adapter, imported from source: core itself has no date library.
import { DateFnsAdapter } from "../../adapters/date-fns/src";
import {
  createEventDragType,
  getEventDragData,
  getExternalDayDrop,
  getExternalDropDays,
  getExternalDropMinutes,
  getExternalDropRange,
  monthMoveDrop,
  MOVE_DROP_KEY,
  placeExternalDrop,
  type ResizeOptions,
  readEventDragData,
  WEEKWISE_EVENT_TYPE,
  type WeekwiseEventDragData,
} from "../src";

const dateUtils = new DateFnsAdapter();

describe("getEventDragData", () => {
  it("gives an event's key, start, end and all-day flag as JSON", () => {
    const date = new Date(2024, 4, 16, 14);
    const json = getEventDragData(dateUtils, { key: "b", date, start: 840, duration: 90, allDay: false, value: null });

    expect(JSON.parse(json) as WeekwiseEventDragData).toEqual({
      key: "b",
      start: date.getTime(),
      end: new Date(2024, 4, 16, 15, 30).getTime(),
      allDay: false,
    });
  });

  it("gives where a timed event was grabbed, within the event", () => {
    const event = { key: "b", date: new Date(2024, 4, 16, 14), start: 840, duration: 90, allDay: false, value: null };

    expect(JSON.parse(getEventDragData(dateUtils, event, 40))).toMatchObject({ grab: 40 });
    expect(JSON.parse(getEventDragData(dateUtils, event, 200))).toMatchObject({ grab: 90 });
    expect(JSON.parse(getEventDragData(dateUtils, event, -5))).toMatchObject({ grab: 0 });
    expect(JSON.parse(getEventDragData(dateUtils, event))).not.toHaveProperty("grab");
  });

  it("ends an all-day event at midnight after its days", () => {
    const date = new Date(2024, 4, 16);
    const json = getEventDragData(dateUtils, { key: 1, date, start: 0, duration: 2 * 1440, allDay: true, value: null });

    expect(JSON.parse(json)).toMatchObject({ key: 1, end: new Date(2024, 4, 18).getTime(), allDay: true });
  });
});

describe("createEventDragType", () => {
  it("gives each calendar a type of its own", () => {
    const types = new Set(Array.from({ length: 100 }, createEventDragType));

    expect(types.size).toBe(100);
    for (const type of types) expect(type).toMatch(/^application\/x-weekwise-calendar-[a-z0-9]+$/);
  });
});

describe("drops of an event of another calendar", () => {
  const timed: WeekwiseEventDragData = {
    key: "b",
    start: new Date(2024, 4, 16, 14, 30).getTime(),
    end: new Date(2024, 4, 16, 16).getTime(),
    allDay: false,
  };
  const allDay: WeekwiseEventDragData = {
    key: "h",
    start: new Date(2024, 4, 16).getTime(),
    end: new Date(2024, 4, 19).getTime(),
    allDay: true,
  };

  it("reads the event a drag carries, and nothing from other drags", () => {
    expect(readEventDragData([{ "text/plain": "x" }, { [WEEKWISE_EVENT_TYPE]: JSON.stringify(timed) }])).toEqual(timed);
    expect(readEventDragData([{ "text/plain": "x" }])).toBeNull();
    expect(readEventDragData(undefined)).toBeNull();
    expect(readEventDragData([{ [WEEKWISE_EVENT_TYPE]: "{not json" }])).toBeNull();
    expect(readEventDragData([{ [WEEKWISE_EVENT_TYPE]: JSON.stringify({ key: "b" }) }])).toBeNull();
    expect(readEventDragData([{ [WEEKWISE_EVENT_TYPE]: JSON.stringify({ ...timed, grab: 30 }) }])).toEqual({
      ...timed,
      grab: 30,
    });
    expect(readEventDragData([{ [WEEKWISE_EVENT_TYPE]: JSON.stringify({ ...timed, grab: "30" }) }])).toBeNull();
  });

  it("parses a drag once, read on every move", () => {
    const items = [{ [WEEKWISE_EVENT_TYPE]: JSON.stringify(timed) }];
    const parse = vi.spyOn(JSON, "parse");
    const first = readEventDragData(items);
    expect(readEventDragData(items)).toBe(first);
    expect(readEventDragData([{ [WEEKWISE_EVENT_TYPE]: JSON.stringify(timed) }])).toBe(first);
    expect(parse).toHaveBeenCalledTimes(1);
    // another drag is read anew
    expect(readEventDragData([{ [WEEKWISE_EVENT_TYPE]: JSON.stringify(allDay) }])).toEqual(allDay);
    parse.mockRestore();
  });

  it("keeps the length of an event on the timeline, else lasts the fallback", () => {
    expect(getExternalDropMinutes(timed, 60)).toBe(90);
    expect(getExternalDropMinutes(allDay, 60)).toBe(60);
    expect(getExternalDropMinutes(null, 45)).toBe(45);
  });

  describe("getExternalDropRange", () => {
    const DAY = 1440;
    const options = (over: Partial<ResizeOptions> = {}): ResizeOptions => ({
      dayCount: 7,
      bounds: { hourMin: 0, hourMax: 24, hideMinMaxTime: false },
      timeStep: 15,
      getFrame: () => [0, DAY],
      canEditDay: () => true,
      ...over,
    });
    // 22:00 to 02:00 the next day, grabbed at its start
    const night: WeekwiseEventDragData = {
      key: "n",
      start: new Date(2024, 4, 16, 22).getTime(),
      end: new Date(2024, 4, 17, 2).getTime(),
      allDay: false,
      grab: 0,
    };

    it("keeps the point an event was grabbed at under the pointer, else starts at the step under it", () => {
      // the pointer at 13:05 of the third day, steps of 15 minutes
      const at = (data: WeekwiseEventDragData | null, minute = 13 * 60 + 5) =>
        getExternalDropRange(dateUtils, data, 60, 2, minute, options());
      expect(at({ ...timed, grab: 60 })).toEqual([2 * DAY + 12 * 60, 2 * DAY + 13 * 60 + 30]);
      expect(at({ ...timed, grab: 52 })).toEqual([2 * DAY + 12 * 60 + 15, 2 * DAY + 13 * 60 + 45]);
      // grabbed elsewhere (the month, the all-day row): the step under the pointer, as anything else
      expect(at(timed, 13 * 60 + 14)).toEqual([2 * DAY + 13 * 60, 2 * DAY + 14 * 60 + 30]);
      expect(at(allDay, 13 * 60 + 14)).toEqual([2 * DAY + 13 * 60, 2 * DAY + 14 * 60]);
      expect(at(null, 13 * 60 + 14)).toEqual([2 * DAY + 13 * 60, 2 * DAY + 14 * 60]);
    });

    it("keeps an event within one day under the pointer, valid only all in the time frame", () => {
      const frame = options({ getFrame: () => [8 * 60, 18 * 60] });
      // 90 minutes from 16:30 end at the frame's end
      expect(getExternalDropRange(dateUtils, { ...timed, grab: 0 }, 60, 1, 16 * 60 + 30, frame)).toEqual([
        DAY + 16 * 60 + 30,
        DAY + 18 * 60,
      ]);
      // past the frame: drawn under the pointer, blocked, as the calendar's own event moved
      expect(getExternalDropRange(dateUtils, { ...timed, grab: 0 }, 60, 1, 17 * 60 + 45, frame)).toBeNull();
      expect(placeExternalDrop(dateUtils, { ...timed, grab: 0 }, 60, 1, 17 * 60 + 45, frame)).toEqual({
        range: [DAY + 17 * 60 + 45, DAY + 19 * 60 + 15],
        valid: false,
      });
      // longer than the frame: it cannot go there
      const short = options({ getFrame: () => [8 * 60, 9 * 60] });
      expect(getExternalDropRange(dateUtils, { ...timed, grab: 0 }, 60, 1, 8 * 60, short)).toBeNull();
    });

    it("refuses an event across midnight where the calendar keeps events within a day", () => {
      const within = options({ acrossMidnight: false });
      expect(placeExternalDrop(dateUtils, night, 60, 1, 22 * 60, within)).toEqual({
        range: [DAY + 22 * 60, 2 * DAY + 2 * 60],
        valid: false,
      });
      expect(placeExternalDrop(dateUtils, night, 60, 1, 22 * 60, options()).valid).toBe(true);
      // one within a day still lands
      expect(placeExternalDrop(dateUtils, { ...timed, grab: 0 }, 60, 1, 10 * 60, within).valid).toBe(true);
    });

    it("moves anything else into the time frame, cut to it, and blocks it under the pointer on a closed day", () => {
      const short = options({ getFrame: () => [8 * 60, 9 * 60] });
      expect(getExternalDropRange(dateUtils, null, 90, 1, 8 * 60, short)).toEqual([DAY + 8 * 60, DAY + 9 * 60]);
      expect(getExternalDropRange(dateUtils, null, 60, 1, 20 * 60, short)).toEqual([DAY + 8 * 60, DAY + 9 * 60]);
      const closed = options({ canEditDay: () => false });
      expect(getExternalDropRange(dateUtils, null, 60, 1, 8 * 60, closed)).toBeNull();
      expect(placeExternalDrop(dateUtils, null, 60, 1, 8 * 60 + 10, closed)).toEqual({
        range: [DAY + 8 * 60, DAY + 9 * 60],
        valid: false,
      });
    });

    it("keeps an event across midnight whole, in the days it reaches", () => {
      expect(getExternalDropRange(dateUtils, night, 60, 1, 23 * 60, options())).toEqual([
        DAY + 23 * 60,
        2 * DAY + 3 * 60,
      ]);
      // longer than a day
      const long = { ...night, end: new Date(2024, 4, 18, 10).getTime() };
      expect(getExternalDropRange(dateUtils, long, 60, 0, 22 * 60, options())).toEqual([22 * 60, 2 * DAY + 10 * 60]);
      // grabbed on its second day, an hour after midnight
      expect(getExternalDropRange(dateUtils, { ...night, grab: 180 }, 60, 3, 60, options())).toEqual([
        2 * DAY + 22 * 60,
        3 * DAY + 2 * 60,
      ]);
    });

    it("refuses an event across midnight where a day it covers is locked", () => {
      const locked = options({ canEditDay: (idx) => idx !== 2 });
      expect(getExternalDropRange(dateUtils, night, 60, 1, 23 * 60, locked)).toBeNull();
      // a day it covers out of view does not count
      expect(getExternalDropRange(dateUtils, night, 60, 6, 23 * 60, options({ canEditDay: (idx) => idx < 7 }))).toEqual(
        [6 * DAY + 23 * 60, 7 * DAY + 3 * 60]
      );
    });
  });

  it("keeps the days of an all-day event, else covers one", () => {
    expect(getExternalDropDays(allDay)).toBe(3);
    expect(getExternalDropDays(timed)).toBe(1);
    expect(getExternalDropDays(null)).toBe(1);
  });

  it("keeps an event's time of day on a day, and makes anything else all-day", () => {
    expect(getExternalDayDrop(dateUtils, timed)).toEqual({ from: 14 * 60 + 30, duration: 90, allDay: false });
    expect(getExternalDayDrop(dateUtils, allDay)).toEqual({ from: 0, duration: 3 * 1440, allDay: true });
    expect(getExternalDayDrop(dateUtils, null)).toEqual({ from: 0, duration: 1440, allDay: true });
  });
});

describe("monthMoveDrop", () => {
  const night = { key: "n", date: new Date(2024, 4, 15, 22), start: 0, duration: 240, allDay: false, value: "Night" };

  it("moves an event across midnight by the days it is dragged, whole, under its own key", () => {
    // grabbed by its second day, the 16th, and dragged onto the 19th: three days on
    const drop = monthMoveDrop(dateUtils, night, new Date(2024, 4, 16), new Date(2024, 4, 19));
    expect(drop?.date).toEqual(new Date(2024, 4, 18));
    expect(drop?.info).toEqual({ from: 22 * 60, duration: 240 });
    expect(drop?.shown).toEqual({ ...night, key: MOVE_DROP_KEY, date: new Date(2024, 4, 18, 22) });
  });

  it("keeps an all-day event's days", () => {
    const trip = { key: "t", date: new Date(2024, 4, 15), start: 0, duration: 2 * 1440, allDay: true, value: null };
    const drop = monthMoveDrop(dateUtils, trip, new Date(2024, 4, 15), new Date(2024, 4, 20));
    expect(drop?.shown).toEqual({ ...trip, key: MOVE_DROP_KEY, date: new Date(2024, 4, 20) });
  });

  it("is null on the day it was grabbed by", () => {
    expect(monthMoveDrop(dateUtils, night, new Date(2024, 4, 15), new Date(2024, 4, 15))).toBeNull();
  });
});

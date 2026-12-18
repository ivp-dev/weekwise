import { describe, expect, it } from "vitest";

// The reference adapter, imported from source: core itself has no date library.
import { DateFnsAdapter } from "../../adapters/date-fns/src";
import { createEventDragType, getEventDragData, type WeekwiseEventDragData } from "../src";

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

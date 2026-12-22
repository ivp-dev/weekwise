import { describe, expect, it } from "vitest";

import { DateFnsAdapter } from "../../adapters/date-fns/src";
import {
  arrangeAllDayRow,
  arrangeEventsByDay,
  buildEventMap,
  dropInAllDayRow,
  formatEventResources,
  getEventColumnResources,
  getEventKeyChange,
  getResourceOrder,
  getTimelineColumnGroups,
  getTimelineColumns,
  isSameEventRange,
  moveEventResource,
  type ColumnResource,
  type ResourceKey,
  type ResourceOrder,
} from "../src";

const dateUtils = new DateFnsAdapter();
const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const bounds = { hourMin: 0, hourMax: 24, hideMinMaxTime: false };
const resources = [
  { id: "anna", title: "Anna" },
  { id: "vera", title: "Vera" },
  { id: "room", title: "Room" },
];
type Item = { id: string; start: Date; end: Date; of?: ResourceKey | ResourceKey[] | null; allDay?: boolean };

const mapOf = (...items: Item[]) =>
  buildEventMap(
    items,
    {
      eventKeyResolver: ({ id }) => id,
      eventTimeFrameResolver: ({ start, end }) => ({ start, end }),
      eventAllDayResolver: ({ allDay }) => allDay ?? false,
      eventResourceResolver: ({ of }) => of,
    },
    dateUtils,
    bounds
  );
const columnsOf = (days: Date[], order: ResourceOrder, map = mapOf()) =>
  getTimelineColumns(dateUtils, days, order, resources, map);

describe("resources of events", () => {
  it("takes one id, several or none", () => {
    const map = mapOf(
      { id: "one", start: at(13, 9), end: at(13, 10), of: "anna" },
      { id: "two", start: at(13, 9), end: at(13, 10), of: ["anna", "room"] },
      { id: "none", start: at(13, 9), end: at(13, 10), of: null }
    );
    expect([...map.values()].map((event) => event.resources)).toEqual([["anna"], ["anna", "room"], []]);
  });

  it("leaves events without them in a calendar without the resolver", () => {
    const map = buildEventMap([{}], {}, dateUtils, bounds);
    expect("resources" in (map.get("1") ?? {})).toBe(false);
  });
});

describe("getResourceOrder", () => {
  const views = { day: { resources: true }, week: { resources: "byResource" } } as const;

  it("is what the view asks for, once there are resources", () => {
    expect(getResourceOrder("day", views, resources)).toBe("byDay");
    expect(getResourceOrder("week", views, resources)).toBe("byResource");
    expect(getResourceOrder("month", views, resources)).toBeUndefined();
    expect(getResourceOrder("week", {}, resources)).toBeUndefined();
    expect(getResourceOrder("week", views, [])).toBeUndefined();
    expect(getResourceOrder("week", views, undefined)).toBeUndefined();
  });
});

describe("getTimelineColumns", () => {
  const days = [at(13), at(14)];
  const read = (columns: { dayIndex: number; resource: ColumnResource }[]) =>
    columns.map(({ dayIndex, resource }) => [dayIndex, resource]);

  it("is a day each without resources", () => {
    expect(read(getTimelineColumns(dateUtils, days))).toEqual([
      [0, undefined],
      [1, undefined],
    ]);
  });

  it("splits the days into resources, or gives each its days", () => {
    expect(read(columnsOf(days, "byDay")).map(([day, id]) => `${id}${day}`)).toEqual([
      "anna0",
      "vera0",
      "room0",
      "anna1",
      "vera1",
      "room1",
    ]);
    expect(read(columnsOf(days, "byResource")).map(([day, id]) => `${id}${day}`)).toEqual([
      "anna0",
      "anna1",
      "vera0",
      "vera1",
      "room0",
      "room1",
    ]);
  });

  it("gives every column a key of its own", () => {
    const keys = columnsOf(days, "byDay", mapOf({ id: "a", start: at(13, 9), end: at(13, 10) })).map(({ key }) => key);
    expect(new Set(keys).size).toBe(8);
  });

  it("has a column for the events of no resource only when these days have some", () => {
    const count = (item: Item) => columnsOf([at(13)], "byDay", mapOf(item)).length;
    expect(count({ id: "a", start: at(13, 9), end: at(13, 10), of: "anna" })).toBe(3);
    expect(count({ id: "a", start: at(13, 9), end: at(13, 10) })).toBe(4);
    // one that is not among the calendar's
    expect(count({ id: "a", start: at(13, 9), end: at(13, 10), of: "gone" })).toBe(4);
    expect(count({ id: "a", start: at(14, 9), end: at(14, 10) })).toBe(3);
    expect(count({ id: "a", start: at(12, 9), end: at(13) })).toBe(3);
    expect(count({ id: "a", start: at(12, 9), end: at(13, 1) })).toBe(4);
  });

  it("groups the columns under their headings", () => {
    const read = (order: ResourceOrder) =>
      getTimelineColumnGroups(columnsOf(days, order), order).map(({ column, span }) => [column, span]);
    expect(read("byDay")).toEqual([
      [0, 3],
      [3, 3],
    ]);
    expect(read("byResource")).toEqual([
      [0, 2],
      [2, 2],
      [4, 2],
    ]);
  });
});

describe("arranging by resource", () => {
  it("draws an event in the column of each of its resources, making room only for those there", () => {
    const map = mapOf(
      { id: "shared", start: at(13, 9), end: at(13, 11), of: ["anna", "room"] },
      { id: "anna's", start: at(13, 9), end: at(13, 11), of: "anna" },
      { id: "vera's", start: at(13, 9), end: at(13, 11), of: "vera" }
    );
    const columns = columnsOf([at(13)], "byDay", map);
    const groups = arrangeEventsByDay(map, dateUtils, 1440, [at(13)], bounds, columns);
    expect(groups.map(({ events }) => events.map(({ key, rect }) => [key, rect.width]))).toEqual([
      [
        ["shared", 85],
        ["anna's", 50],
      ],
      [["vera's", 100]],
      [["shared", 100]],
    ]);
  });

  it("draws an event across midnight in its resource's column of each day", () => {
    const map = mapOf({ id: "night", start: at(13, 22), end: at(14, 6), of: "vera" });
    const days = [at(13), at(14)];
    const groups = arrangeEventsByDay(map, dateUtils, 1440, days, bounds, columnsOf(days, "byResource", map));
    expect(groups.map(({ events }) => events.map(({ isStart, isEnd }) => [isStart, isEnd]))).toEqual([
      [],
      [],
      [[true, false]],
      [[false, true]],
      [],
      [],
    ]);
  });

  it("draws an all-day event as one bar over a resource's days, or a bar in each day", () => {
    const map = mapOf({ id: "trip", start: at(13), end: at(15), of: "vera", allDay: true });
    const days = [at(13), at(14), at(15)];
    const read = (order: ResourceOrder) =>
      arrangeAllDayRow(map, dateUtils, days, Infinity, undefined, columnsOf(days, order, map)).bars.map(
        ({ column, span, lane, isStart, isEnd }) => [column, span, lane, isStart, isEnd]
      );
    expect(read("byResource")).toEqual([[3, 2, 0, true, true]]);
    expect(read("byDay")).toEqual([
      [1, 1, 0, true, false],
      [4, 1, 0, false, true],
    ]);
  });

  it("draws an all-day event of two resources side by side as two bars", () => {
    const map = mapOf({ id: "trip", start: at(13), end: at(14), of: ["anna", "vera"], allDay: true });
    const { bars } = arrangeAllDayRow(map, dateUtils, [at(13)], Infinity, undefined, columnsOf([at(13)], "byDay", map));
    expect(bars.map(({ column, span, lane }) => [column, span, lane])).toEqual([
      [0, 1, 0],
      [1, 1, 0],
    ]);
  });

  it("counts the bars out of the lanes by column", () => {
    const allDay = (id: string, of: string) => ({ id, start: at(13), end: at(14), of, allDay: true });
    const map = mapOf(allDay("a", "vera"), allDay("b", "vera"), allDay("c", "vera"), allDay("d", "anna"));
    const columns = columnsOf([at(13)], "byDay", map);
    expect(arrangeAllDayRow(map, dateUtils, [at(13)], 2, undefined, columns).hidden).toEqual([0, 1, 0]);
  });
});

describe("moveEventResource", () => {
  it("puts one resource in place of another, the rest staying", () => {
    expect(moveEventResource(["anna", "room"], "anna", "vera")).toEqual(["vera", "room"]);
  });

  it("merges into one it has already", () => {
    expect(moveEventResource(["anna", "vera", "room"], "anna", "vera")).toEqual(["vera", "room"]);
  });

  it("gives a resource to an event of none, or takes one away", () => {
    expect(moveEventResource([], null, "vera")).toEqual(["vera"]);
    expect(moveEventResource(["gone"], null, "vera")).toEqual(["vera"]);
    expect(moveEventResource(["anna", "room"], "anna", null)).toEqual(["room"]);
  });

  it("changes nothing in the same column or without resources", () => {
    expect(moveEventResource(["anna"], "anna", "anna")).toBeUndefined();
    expect(moveEventResource([], null, null)).toBeUndefined();
    expect(moveEventResource(undefined, undefined, undefined)).toBeUndefined();
  });
});

describe("columns of an event", () => {
  const columns = columnsOf([at(13)], "byDay");

  it("are those of its resources, or of none of them", () => {
    expect(getEventColumnResources(["room", "anna"], columns)).toEqual(["anna", "room"]);
    expect(getEventColumnResources(["gone"], columns)).toEqual([null]);
    expect(getEventColumnResources(["anna"], getTimelineColumns(dateUtils, [at(13)]))).toEqual([undefined]);
  });

  it("are named", () => {
    expect(formatEventResources(["room", "anna"], columns, resources)).toBe("Anna, Room");
    expect(formatEventResources([], columns, resources, "No resource")).toBe("No resource");
    expect(formatEventResources([], getTimelineColumns(dateUtils, [at(13)]), resources, "No resource")).toBe("");
  });
});

describe("dropping in the all-day row", () => {
  it("changes the resource alone on the same day", () => {
    const event = { date: at(13), duration: 1440, allDay: true };
    expect(dropInAllDayRow(dateUtils, event, at(13), at(13))).toBeNull();
    expect(dropInAllDayRow(dateUtils, event, at(13), at(13), ["vera"])).toEqual({
      date: at(13),
      info: { from: 0, duration: 1440, allDay: true, resources: ["vera"] },
    });
  });
});

describe("the keyboard", () => {
  const press = (of: ResourceKey[], resource: ColumnResource, key: string, disabled = false, start = at(13, 9)) => {
    const map = mapOf({ id: "a", start, end: at(13, 10), of });
    const event = map.get("a");
    if (!event) throw new Error("no event");
    return getEventKeyChange(
      dateUtils,
      event,
      { key, altKey: true, shiftKey: false, ctrlKey: false, metaKey: false },
      {
        bounds,
        preventOutBoundsChanges: false,
        allowAcrossMidnight: true,
        canEditDay: () => !disabled,
        view: "day",
        timeStep: 15,
        columns: columnsOf([at(13)], "byDay", map),
        resource,
      }
    );
  };

  it("moves an event of the day view to the next resource", () => {
    expect(press(["anna"], "anna", "ArrowRight")).toEqual({
      date: at(13),
      info: { from: 540, duration: 60, resources: ["vera"] },
    });
    expect(press(["vera"], "vera", "ArrowLeft")?.info.resources).toEqual(["anna"]);
  });

  it("goes over the resources the event has: none is lost", () => {
    expect(press(["anna", "vera"], "anna", "ArrowRight")?.info.resources).toEqual(["room", "vera"]);
  });

  it("stops at the last one, and where the day cannot be edited", () => {
    expect(press(["room"], "room", "ArrowRight")).toBeNull();
    expect(press(["anna"], "anna", "ArrowRight", true)).toBeNull();
  });

  it("gives a resource to an event of none", () => {
    expect(press([], null, "ArrowLeft")?.info.resources).toEqual(["room"]);
  });

  it("still moves by days without columns of resources", () => {
    expect(press(["anna"], undefined, "ArrowRight")?.date).toEqual(at(14));
  });

  it("tells a change of resource from no change", () => {
    const event = { date: at(13, 9), duration: 60, allDay: false };
    expect(isSameEventRange(dateUtils, { ...event, resources: ["a"] }, { ...event, resources: ["a"] })).toBe(true);
    expect(isSameEventRange(dateUtils, { ...event, resources: ["a"] }, { ...event, resources: ["b"] })).toBe(false);
  });
});

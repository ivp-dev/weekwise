import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import {
  addShownDays,
  arrangeAllDayRow,
  arrangeEventsByDay,
  arrangeMonthWeek,
  getDatePickerModel,
  getEventKeyChange,
  getMonthGrid,
  getNavigationDay,
  getShownDays,
  getTimelineColumns,
  getViewChangeTarget,
  getViewHeading,
  getViewName,
  getViewRange,
  getVisibleDays,
  getWeekdayNames,
  normalizeViewValue,
  openDatePicker,
  resolveMessages,
  splitIntoWeeks,
  type EventData,
  type EventMap,
} from "../src";

const dateUtils = new DateFnsAdapter();
const BOUNDS = { hourMin: 0, hourMax: 24, hideMinMaxTime: false };
// December 2026: the 21st is a Monday, the 25th a Friday
const on = (day: number, hour = 0) => new Date(2026, 11, day, hour);
const NO_WEEKENDS = getShownDays([0, 6]);
const THREE = getShownDays(undefined, 3);
const THREE_WORKING = getShownDays([0, 6], 3);
const MONDAY = 1;

const event = (key: string, date: Date, hours: number, allDay = false): EventData => ({
  key,
  date,
  start: date.getHours() * 60,
  duration: hours * 60,
  allDay,
  value: null,
});
const mapOf = (...events: EventData[]): EventMap<unknown> => new Map(events.map((it) => [it.key, it]));
const datesOf = (days: Date[]) => days.map((day) => day.getDate());

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(on(22, 10));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("getShownDays", () => {
  it("is the same object for the same days", () => {
    expect(getShownDays([6, 0, 0])).toBe(NO_WEEKENDS);
    expect(getShownDays([])).toBe(getShownDays());
    expect(getShownDays([0], 3)).not.toBe(getShownDays([0]));
  });

  it("hides nothing when the whole week is hidden, and shows a day at least", () => {
    expect(getShownDays([0, 1, 2, 3, 4, 5, 6]).hidden).toEqual([]);
    expect(getShownDays(undefined, 0).count).toBe(1);
    expect(getShownDays(undefined, 2.7).count).toBe(2);
  });
});

describe("addShownDays", () => {
  it("counts the days shown alone", () => {
    expect(addShownDays(dateUtils, on(25), 1, NO_WEEKENDS)).toEqual(on(28));
    expect(addShownDays(dateUtils, on(28), -3, NO_WEEKENDS)).toEqual(on(23));
    expect(addShownDays(dateUtils, on(26), 0, NO_WEEKENDS)).toEqual(on(28));
    expect(addShownDays(dateUtils, on(26), -1, NO_WEEKENDS)).toEqual(on(25));
  });
});

describe("the days of the week view", () => {
  const columnsOf = (value: Date, shown = NO_WEEKENDS) =>
    getTimelineColumns(
      dateUtils,
      getVisibleDays(dateUtils, "week", value, MONDAY, shown),
      undefined,
      undefined,
      undefined,
      shown
    );

  it("leaves the hidden days without a column", () => {
    expect(columnsOf(on(21)).map(({ date }) => date.getDate())).toEqual([21, 22, 23, 24, 25]);
    // Wednesday is still between the others
    expect(columnsOf(on(21), getShownDays([3])).map(({ dayIndex }) => dayIndex)).toEqual([0, 1, 3, 4, 5, 6]);
  });

  it("begins at the first day shown of a week from a hidden one", () => {
    expect(datesOf(getVisibleDays(dateUtils, "week", on(20), 0, NO_WEEKENDS))).toEqual([21, 22, 23, 24, 25]);
  });

  it("shows some days in a row from any day, over the hidden ones", () => {
    expect(columnsOf(on(22), THREE).map(({ date }) => date.getDate())).toEqual([22, 23, 24]);
    expect(columnsOf(on(25), THREE_WORKING).map(({ date }) => date.getDate())).toEqual([25, 28, 29]);
    // a hidden day gives way to the next
    expect(normalizeViewValue(dateUtils, "week", on(26, 15), MONDAY, THREE_WORKING)).toEqual(on(28));
    expect(getViewRange(dateUtils, "week", on(25), MONDAY, THREE_WORKING)).toEqual({ start: on(25), end: on(30) });
  });

  it("tells the columns of more than a week apart", () => {
    const keys = columnsOf(on(21), getShownDays(undefined, 14)).map(({ key }) => key);
    expect(new Set(keys).size).toBe(14);
  });

  it("shows a hidden day opened in the day view", () => {
    const days = getVisibleDays(dateUtils, "day", on(26), MONDAY, NO_WEEKENDS);
    expect(getTimelineColumns(dateUtils, days, undefined, undefined, undefined, NO_WEEKENDS)).toHaveLength(1);
  });

  it("draws an event across hidden days on both sides of them", () => {
    const days = getVisibleDays(dateUtils, "week", on(25), MONDAY, THREE_WORKING);
    const columns = columnsOf(on(25), THREE_WORKING);
    const night = event("night", on(25, 22), 60); // to Monday 10:00
    const groups = arrangeEventsByDay(mapOf(night), dateUtils, 24 * 60, days, BOUNDS, columns);
    expect(groups.map(({ events }) => events.map(({ start, duration }) => [start, duration]))).toEqual([
      [[22 * 60, 2 * 60]],
      [[0, 10 * 60]],
      [],
    ]);

    const trip = event("trip", on(25), 4 * 24, true); // Friday to Monday
    const weekend = event("weekend", on(26), 2 * 24, true);
    const { bars } = arrangeAllDayRow(mapOf(trip, weekend), dateUtils, days, 3, undefined, columns);
    expect(bars).toHaveLength(1);
    expect(bars[0]).toMatchObject({ key: "trip", column: 0, span: 2, isStart: true, isEnd: true });
  });
});

describe("navigation", () => {
  const go = (view: "day" | "week", from: Date, direction: 1 | -1, shown = THREE_WORKING, selected = from) =>
    getNavigationDay(dateUtils, view, from, selected, direction, shown);

  it("goes by the days shown in a row, and back to the same ones", () => {
    expect(go("week", on(22), 1, THREE)).toEqual(on(25));
    expect(go("week", on(25), 1)).toEqual(on(30));
    expect(go("week", on(30), -1)).toEqual(on(25));
    // from the first day, not from the one selected
    expect(go("week", on(22), 1, THREE, on(24))).toEqual(on(25));
  });

  it("goes on from the days shown for a hidden one, as a controlled value may be", () => {
    // Saturday 26: Monday 28 to Wednesday 30 are shown
    expect(go("week", on(26), 1)).toEqual(on(31));
    expect(go("week", on(26), -1)).toEqual(on(23));
  });

  it("goes over hidden days in the day view", () => {
    expect(go("day", on(25), 1)).toEqual(on(28));
    expect(go("day", on(28), -1)).toEqual(on(25));
  });

  it("opens the days in a row at the selected day, else at today", () => {
    const open = (value: Date, selected?: Date) =>
      getViewChangeTarget(dateUtils, "month", "week", value, MONDAY, selected, THREE);
    expect(open(on(1), on(9))).toEqual(on(9));
    expect(open(on(1))).toEqual(on(22));
    // the week turns into three days of it
    expect(getViewChangeTarget(dateUtils, "week", "week", on(21), MONDAY, undefined, THREE, getShownDays())).toEqual(
      on(22)
    );
  });
});

describe("the heading and the name of the view", () => {
  it("are of the days shown", () => {
    const heading = (value: Date, shown = NO_WEEKENDS) => getViewHeading(dateUtils, "week", value, MONDAY, shown);
    expect(heading(on(21))).toMatch(/21\s*–\s*25/);
    expect(heading(on(25), THREE_WORKING)).toMatch(/25\s*–\s*29/);
  });

  it("names them in English for a locale `Intl` does not know", () => {
    const messages = resolveMessages("x-pseudo");
    expect(getViewName("x-pseudo", messages, "week", THREE)).toBe("3 days");
  });

  it("names some days by their number, but for a word of the page's", () => {
    const name = (locale: string, shown = THREE, messages = resolveMessages(locale)) =>
      getViewName(locale, messages, "week", shown);
    expect(name("en-US")).toBe("3 days");
    expect(name("ru")).toBe("3 дня");
    expect(name("en-US", NO_WEEKENDS)).toBe("Week");
    expect(name("en-US", THREE, resolveMessages("en-US", { week: "Shift" }))).toBe("Shift");
  });
});

describe("the month", () => {
  it("has six weeks of the days shown", () => {
    const days = getMonthGrid(dateUtils, on(1), MONDAY, NO_WEEKENDS);
    expect(days).toHaveLength(30);
    expect(splitIntoWeeks(days).map((week) => week.length)).toEqual([5, 5, 5, 5, 5, 5]);
    expect(getWeekdayNames(dateUtils, MONDAY, NO_WEEKENDS)).toHaveLength(5);
  });

  it("begins with a week that has a day of the month to show", () => {
    // 1 August 2026 is a Saturday
    const august = new Date(2026, 7, 1);
    expect(getMonthGrid(dateUtils, august, MONDAY, NO_WEEKENDS)[0]).toEqual(new Date(2026, 7, 3));
    expect(getViewRange(dateUtils, "month", august, MONDAY, NO_WEEKENDS).start).toEqual(new Date(2026, 7, 3));
  });

  it("joins the days on both sides of a hidden one in one bar", () => {
    const days = getMonthGrid(dateUtils, on(1), MONDAY, getShownDays([3]));
    const week = splitIntoWeeks(days)[3]; // 21…27 without the 23rd
    const { bars } = arrangeMonthWeek(mapOf(event("trip", on(22), 3 * 24, true)), dateUtils, week, 3);
    expect(bars).toMatchObject([{ column: 1, span: 2, isStart: true, isEnd: true }]);
  });
});

describe("the date picker", () => {
  const modelOf = (viewValue: Date, shown = THREE_WORKING) => {
    const ctx = {
      dateUtils,
      view: "week" as const,
      viewValue,
      selectedDate: viewValue,
      startWeek: MONDAY,
      shown,
    } as const;
    return getDatePickerModel(ctx, openDatePicker(ctx));
  };

  it("marks the days shown in a row as one band, over the ends of weeks", () => {
    const model = modelOf(on(25));
    const selected = model.rows.flat().filter((cell) => cell.isSelected);
    expect(selected.map((cell) => cell.label)).toEqual(["25", "26", "27", "28", "29"]);
    expect(selected.filter((cell) => cell.isRangeStart).map((cell) => cell.label)).toEqual(["25", "28"]);
    expect(selected.filter((cell) => cell.isRangeEnd).map((cell) => cell.label)).toEqual(["27", "29"]);
    // the days begin at the one picked: hovering marks no whole week
    expect(model.isWeekPick).toBe(false);
    expect(modelOf(on(21), NO_WEEKENDS).isWeekPick).toBe(true);
  });
});

describe("moving by the keyboard", () => {
  const press = (it: EventData, key: string, shiftKey = false, view: "week" | "month" = "week") =>
    getEventKeyChange(
      dateUtils,
      it,
      { key, altKey: true, shiftKey, ctrlKey: false, metaKey: false },
      {
        view,
        timeStep: 15,
        bounds: BOUNDS,
        preventOutBoundsChanges: false,
        allowAcrossMidnight: true,
        canEditDay: () => true,
        shown: NO_WEEKENDS,
      }
    );

  it("goes over the hidden days", () => {
    expect(press(event("a", on(25, 9), 1), "ArrowRight")?.date).toEqual(on(28));
    expect(press(event("a", on(28, 9), 1), "ArrowLeft", false, "month")?.date).toEqual(on(25));
  });

  it("takes the end of an event over them, and back", () => {
    const day = (days: number) => days * 24 * 60;
    expect(press(event("a", on(25), 24, true), "ArrowRight", true)?.info.duration).toBe(day(4));
    expect(press(event("a", on(25), 4 * 24, true), "ArrowLeft", true)?.info.duration).toBe(day(1));
  });

  it("leaves an event partly on hidden days where it can be seen", () => {
    // Friday and Saturday: on Saturday and Sunday it would be out of sight, on Sunday and Monday not
    expect(press(event("a", on(25), 48, true), "ArrowRight")?.date).toEqual(on(27));
  });
});

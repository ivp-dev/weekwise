import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { enUS } from "date-fns/locale/en-US";

import { DateFnsAdapter } from "../../adapters/date-fns/src";
import {
  getDatePickerAnchor,
  getDatePickerModel,
  moveDatePickerFocus,
  openDatePicker,
  pickDatePicker,
  shiftDatePicker,
  zoomInDatePicker,
  zoomOutDatePicker,
  type CalendarView,
  type DatePickerContext,
  type DatePickerState,
} from "../src";

const dateUtils = new DateFnsAdapter({ locale: enUS });
const day = (y: number, m: number, d: number) => new Date(y, m, d);
const text = (date: Date) => date.toDateString();

// Wednesday 15 May 2024; its week (Monday start) is 13…19 May
const ctx = (view: CalendarView, viewValue = day(2024, 4, 15), selectedDate?: Date): DatePickerContext<Date> => ({
  dateUtils,
  view,
  viewValue,
  selectedDate,
  startWeek: 1,
});

const titleOf = (c: DatePickerContext<Date>, state: DatePickerState<Date>) => getDatePickerModel(c, state).title;
const selected = (c: DatePickerContext<Date>, state: DatePickerState<Date>) =>
  getDatePickerModel(c, state)
    .rows.flat()
    .filter((cell) => cell.isSelected)
    .map((cell) => cell.label);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(day(2026, 11, 6));
});

afterEach(() => vi.useRealTimers());

describe("date picker", () => {
  it("opens at the view's level", () => {
    expect(openDatePicker(ctx("day")).level).toBe("days");
    expect(openDatePicker(ctx("week")).level).toBe("days");
    expect(openDatePicker(ctx("month")).level).toBe("months");
    expect(openDatePicker(ctx("year")).level).toBe("years");

    expect(titleOf(ctx("week"), openDatePicker(ctx("week")))).toBe("May 2024");
    expect(titleOf(ctx("month"), openDatePicker(ctx("month")))).toBe("2024");
    expect(titleOf(ctx("year"), openDatePicker(ctx("year")))).toBe("2016 – 2027");
  });

  it("selects a day, a week row, a month or a year", () => {
    expect(selected(ctx("day"), openDatePicker(ctx("day")))).toEqual(["15"]);
    // a view value inside the week, not its first day, still marks the whole week
    expect(selected(ctx("week"), openDatePicker(ctx("week")))).toEqual(["13", "14", "15", "16", "17", "18", "19"]);
    expect(selected(ctx("month"), openDatePicker(ctx("month")))).toEqual(["May"]);
    expect(selected(ctx("year"), openDatePicker(ctx("year")))).toEqual(["2024"]);

    const week = getDatePickerModel(ctx("week"), openDatePicker(ctx("week")))
      .rows.flat()
      .filter((cell) => cell.isSelected);
    expect(week.map((cell) => [cell.isRangeStart, cell.isRangeEnd])).toEqual([
      [true, false],
      [false, false],
      [false, false],
      [false, false],
      [false, false],
      [false, false],
      [false, true],
    ]);
  });

  it("anchors a week across two months on the selected day, else on its middle", () => {
    const week = day(2024, 6, 29); // Monday 29 July … Sunday 4 August
    expect(text(getDatePickerAnchor(ctx("week", week)))).toBe(text(day(2024, 7, 1)));
    expect(text(getDatePickerAnchor(ctx("week", week, day(2024, 6, 30))))).toBe(text(day(2024, 6, 30)));
    // a selected day out of the period shown does not count
    expect(text(getDatePickerAnchor(ctx("week", week, day(2024, 0, 1))))).toBe(text(day(2024, 7, 1)));
  });

  it("pages by a month, a year or twelve years", () => {
    const days = shiftDatePicker(ctx("day"), openDatePicker(ctx("day")), 1);
    expect(titleOf(ctx("day"), days)).toBe("June 2024");
    const months = shiftDatePicker(ctx("month"), openDatePicker(ctx("month")), -1);
    expect(titleOf(ctx("month"), months)).toBe("2023");
    const years = shiftDatePicker(ctx("year"), openDatePicker(ctx("year")), 1);
    expect(titleOf(ctx("year"), years)).toBe("2028 – 2039");
  });

  it("zooms out to the years and back in, commits at the view's level", () => {
    const c = ctx("week");
    const months = zoomOutDatePicker(c, openDatePicker(c));
    if (!months) throw new Error("no months level");
    const years = zoomOutDatePicker(c, months);
    if (!years) throw new Error("no years level");
    expect(zoomOutDatePicker(c, years)).toBeNull();

    const zoomedToYear = pickDatePicker(c, years, day(2025, 0, 1));
    if (zoomedToYear.type !== "zoom") throw new Error("expected a zoom");
    expect(titleOf(c, zoomedToYear.state)).toBe("2025");

    const zoomedToMonth = pickDatePicker(c, zoomedToYear.state, day(2025, 1, 1));
    if (zoomedToMonth.type !== "zoom") throw new Error("expected a zoom");
    expect(titleOf(c, zoomedToMonth.state)).toBe("February 2025");

    expect(pickDatePicker(c, zoomedToMonth.state, day(2025, 1, 12))).toEqual({
      type: "commit",
      date: day(2025, 1, 12),
    });
    expect(pickDatePicker(ctx("month"), openDatePicker(ctx("month")), day(2024, 7, 1))).toEqual({
      type: "commit",
      date: day(2024, 7, 1),
    });
  });

  it("zooms back in on Escape to the day it left, and closes at the view's level", () => {
    const c = ctx("day");
    const opened = openDatePicker(c);
    const moved = shiftDatePicker(c, opened, 1); // 15 June
    const months = zoomOutDatePicker(c, moved);
    if (!months) throw new Error("no months level");
    const back = zoomInDatePicker(c, months);
    expect(back?.level).toBe("days");
    expect(back && text(back.focused)).toBe(text(day(2024, 5, 15)));
    expect(zoomInDatePicker(c, opened)).toBeNull();
    // the month view does not zoom in below its months
    expect(zoomInDatePicker(ctx("month"), openDatePicker(ctx("month")))).toBeNull();
  });

  it("moves the focus by keys, onto the next page when it leaves this one", () => {
    const c = ctx("day");
    const move = (state: DatePickerState<Date> | null, key: string, shiftKey = false) => {
      if (!state) throw new Error("no state");
      return moveDatePickerFocus(c, state, key, shiftKey);
    };
    const opened = openDatePicker(c);
    expect(text(move(opened, "ArrowRight")?.focused ?? opened.focused)).toBe(text(day(2024, 4, 16)));
    expect(text(move(opened, "Home")?.focused ?? opened.focused)).toBe(text(day(2024, 4, 13)));
    expect(text(move(opened, "End")?.focused ?? opened.focused)).toBe(text(day(2024, 4, 19)));

    const next = move(move(move(opened, "ArrowDown"), "ArrowDown"), "ArrowDown"); // 5 June
    expect(next && titleOf(c, next)).toBe("June 2024");
    expect(move(opened, "PageUp", true)?.page).toEqual(day(2023, 4, 1));
    expect(move(opened, "Enter")).toBeNull();

    const years = openDatePicker(ctx("year"));
    // 2024 is the third column of 2016 – 2027 (2016, 2017, 2018 | 2019 …)
    expect(moveDatePickerFocus(ctx("year"), years, "Home")?.focused.getFullYear()).toBe(2022);
    expect(moveDatePickerFocus(ctx("year"), years, "ArrowUp")?.focused.getFullYear()).toBe(2021);
  });

  it("stays at the days in every view with level days (the sidebar's month)", () => {
    const inline = (view: CalendarView): DatePickerContext<Date> => ({ ...ctx(view), level: "days" });
    for (const view of ["day", "week", "month", "year"] as const) {
      const state = openDatePicker(inline(view));
      expect(state.level).toBe("days");
      // a pick commits the day, and Escape has nothing to zoom back to
      expect(pickDatePicker(inline(view), state, day(2024, 4, 20))).toEqual({ type: "commit", date: day(2024, 4, 20) });
      expect(zoomInDatePicker(inline(view), state)).toBeNull();
    }
    // zoomed out from the title, a month picked opens its days
    const months = zoomOutDatePicker(inline("month"), openDatePicker(inline("month")));
    expect(months?.level).toBe("months");
    const zoomed = months && pickDatePicker(inline("month"), months, day(2024, 7, 1));
    expect(zoomed?.type === "zoom" && titleOf(inline("month"), zoomed.state)).toBe("August 2024");

    // the month shown is a band of its days, row by row; a year marks none
    const month = getDatePickerModel(inline("month"), openDatePicker(inline("month")))
      .rows.flat()
      .filter((cell) => cell.isSelected);
    expect(month.map((cell) => cell.label)).toEqual(Array.from({ length: 31 }, (_, idx) => String(idx + 1)));
    expect(month.filter((cell) => cell.isRangeStart).map((cell) => cell.label)).toEqual(["1", "6", "13", "20", "27"]);
    expect(month.filter((cell) => cell.isRangeEnd).map((cell) => cell.label)).toEqual(["5", "12", "19", "26", "31"]);
    expect(selected(inline("year"), openDatePicker(inline("year")))).toEqual([]);
  });

  it("marks today and the days of other months", () => {
    const c = ctx("day", day(2026, 11, 1));
    const cells = getDatePickerModel(c, openDatePicker(c)).rows.flat();
    expect(cells.filter((cell) => cell.isToday).map((cell) => cell.label)).toEqual(["6"]);
    expect(cells[0]?.isOutside).toBe(true); // Monday 30 November
    expect(getDatePickerModel(c, openDatePicker(c)).weekdays[0]).toBe("Mon");
  });
});

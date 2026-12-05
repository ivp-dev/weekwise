import { afterEach, describe, expect, it, vi } from "vitest";

const de = "de";
const enUS = "en-US";
const ru = "ru";

import { LuxonAdapter } from "../src";

const adapter = new LuxonAdapter();

const DATE = new Date(2024, 4, 15, 14, 30, 45, 123); // Wednesday, May 15 2024

describe("LuxonAdapter", () => {
  describe("locale", () => {
    it("defaults to en-GB: day-first dates, 24-hour time, weeks from Monday", () => {
      expect(adapter.locale).toBe("en-GB");
      expect(adapter.weekStartsOn).toBe(1);
      expect(adapter.format(DATE, "dateTimeShort")).toBe("15/05/2024, 14:30");
    });

    it("formats names, dates and times in the given locale", () => {
      const ruAdapter = new LuxonAdapter({ locale: ru });
      expect(ruAdapter.locale).toBe("ru");
      expect(ruAdapter.weekStartsOn).toBe(1);
      expect(ruAdapter.format(DATE, "date")).toBe("15.05.2024");
      expect(ruAdapter.format(DATE, "timeShort")).toBe("14:30");
      // standalone month name (nominative) vs. month in a date (genitive)
      expect(ruAdapter.format(DATE, "monthLong")).toBe("май");
      expect(ruAdapter.format(DATE, "dateLong")).toBe("15 мая 2024 г.");
      expect(ruAdapter.weekDayShortName(1)).toBe("пн");
      expect(new LuxonAdapter({ locale: ru, formats: { weekdayShort: "ccccc" } }).weekDayShortName(1)).toBe("П");
      expect(ruAdapter.monthFullName(DATE)).toBe("май");
    });

    it("uses the locale's clock and first day of the week", () => {
      const usAdapter = new LuxonAdapter({ locale: enUS });
      expect(usAdapter.locale).toBe("en-US");
      expect(usAdapter.weekStartsOn).toBe(0);
      expect(usAdapter.format(DATE, "date")).toBe("5/15/2024");
      expect(usAdapter.format(DATE, "timeShort")).toBe("2:30 PM");
      expect(usAdapter.getStartOfWeek(DATE)).toEqual(new Date(2024, 4, 12));
      expect(adapter.getStartOfWeek(DATE)).toEqual(new Date(2024, 4, 13));
    });

    it("parses localized patterns", () => {
      const deAdapter = new LuxonAdapter({ locale: de });
      expect(deAdapter.parse("15.05.2024", "date")).toEqual(new Date(2024, 4, 15));
      expect(deAdapter.isMatch("15.05.2024", "date")).toBe(true);
    });

    it("lets patterns be overridden", () => {
      const custom = new LuxonAdapter({ formats: { timeShort: "h:mm a" } });
      expect(custom.format(DATE, "timeShort")).toBe("2:30 pm");
      expect(custom.format(DATE, "date")).toBe("15/05/2024");
    });

    it("withLocale keeps pattern overrides", () => {
      const custom = new LuxonAdapter({ formats: { timeShort: "HH.mm" } }).withLocale(ru);
      expect(custom.locale).toBe("ru");
      expect(custom.format(DATE, "timeShort")).toBe("14.30");
      expect(custom.format(DATE, "date")).toBe("15.05.2024");
    });

    it("methods work when destructured", () => {
      const { format, weekDayShortName, getStartOfWeek } = new LuxonAdapter({ locale: ru });
      expect(format(DATE, "monthLong")).toBe("май");
      expect(weekDayShortName(0)).toBe("вс");
      expect(getStartOfWeek(DATE)).toEqual(new Date(2024, 4, 13));
    });
  });

  describe("time zone", () => {
    it("reads and builds dates in its zone", () => {
      const newYork = new LuxonAdapter({ timeZone: "America/New_York" });
      const moment = new Date(Date.UTC(2024, 4, 15, 2, 30)); // 22:30 on May 14 in New York
      expect(newYork.getHours(moment)).toBe(22);
      expect(newYork.getMonthDay(moment)).toBe(14);
      expect(newYork.getStartOfDay(moment)).toEqual(new Date(Date.UTC(2024, 4, 14, 4)));
      expect(newYork.format(moment, "yyyy-MM-dd HH:mm")).toBe("2024-05-14 22:30");
      expect(newYork.parse("2024-05-14 22:30", "yyyy-MM-dd HH:mm")).toEqual(moment);
      expect(newYork.withLocale("ru").timeZone).toBe("America/New_York");
    });

    it("names weekdays in its zone, whatever the runtime's zone", () => {
      // the zones furthest apart: a midnight in the runtime's zone is another day in one of them
      for (const timeZone of ["Pacific/Pago_Pago", "Pacific/Kiritimati"]) {
        const zoned = new LuxonAdapter({ timeZone });
        expect([0, 1, 6].map((day) => zoned.weekDayShortName(day))).toEqual(["Sun", "Mon", "Sat"]);
      }
    });
  });

  describe("format", () => {
    it("formats built-in date format patterns", () => {
      expect(adapter.format(DATE, "dayNum")).toBe("15");
      expect(adapter.format(DATE, "weekdayLong")).toBe("Wednesday");
      expect(adapter.format(DATE, "monthLong")).toBe("May");
      expect(adapter.format(DATE, "month")).toBe("May");
      expect(adapter.format(DATE, "dateTimeShort")).toBe("15/05/2024, 14:30");
      expect(adapter.format(DATE, "dateTime")).toBe("15/05/2024, 14:30:45");
      expect(adapter.format(DATE, "dateTimeLong")).toBe("15 May 2024, 14:30");
      expect(adapter.format(DATE, "date")).toBe("15/05/2024");
      expect(adapter.format(DATE, "dateLong")).toBe("15 May 2024");
      expect(adapter.format(DATE, "dateShort")).toBe("15 May");
      expect(adapter.format(DATE, "time")).toBe("14:30:45");
      expect(adapter.format(DATE, "timeShort")).toBe("14:30");
      expect(adapter.format(DATE, "timeCompact")).toBe("14:30");
    });

    it("uses the dateTime pattern by default", () => {
      expect(adapter.format(DATE)).toBe("15/05/2024, 14:30:45");
    });

    it("formats with custom format strings", () => {
      expect(adapter.format(DATE, "yyyy/MM/dd")).toBe("2024/05/15");
      expect(adapter.format(DATE, "hh:mm a")).toBe("02:30 pm");
      expect(adapter.format(DATE, "MMM d, yyyy")).toBe("May 15, 2024");
    });

    it("accepts string and number dates", () => {
      expect(adapter.format("2024-05-15T14:30:00", "yyyy-MM-dd HH:mm")).toBe("2024-05-15 14:30");
      expect(adapter.format(DATE.getTime(), "date")).toBe("15/05/2024");
    });
  });

  describe("tryFormat", () => {
    it("formats valid dates and returns null for invalid ones", () => {
      expect(adapter.tryFormat(DATE, "date")).toBe("15/05/2024");
      expect(adapter.tryFormat("not a date", "date")).toBeNull();
    });
  });

  describe("parse", () => {
    it("parses strings using built-in and custom patterns", () => {
      expect(adapter.parse("15/05/2024, 14:30", "dateTimeShort")).toEqual(new Date(2024, 4, 15, 14, 30));
      expect(adapter.parse("15/05/2024", "dd/MM/yyyy")).toEqual(new Date(2024, 4, 15));
    });
  });

  describe("tryParse", () => {
    it("parses valid strings and returns null for invalid ones", () => {
      expect(adapter.tryParse("2024-05-15", "yyyy-MM-dd")).toEqual(new Date(2024, 4, 15));
      expect(adapter.tryParse("not a date", "dateTimeShort")).toBeNull();
    });
  });

  describe("parseISO", () => {
    it("parses ISO date time strings", () => {
      expect(adapter.parseISO("2024-05-15T14:30:00")).toEqual(new Date(2024, 4, 15, 14, 30));
    });
  });

  describe("toISO", () => {
    it("writes the time to the second with the offset of the adapter's zone", () => {
      const moment = new Date(Date.UTC(2026, 11, 8, 14, 0, 30, 500));
      expect(new LuxonAdapter({ timeZone: "Europe/Berlin" }).toISO(moment)).toBe("2026-12-08T15:00:30+01:00");
      expect(new LuxonAdapter({ timeZone: "America/New_York" }).toISO(moment)).toBe("2026-12-08T09:00:30-05:00");
      // summer time
      expect(new LuxonAdapter({ timeZone: "Europe/Berlin" }).toISO("2026-07-08T15:00")).toBe(
        "2026-07-08T15:00:00+02:00"
      );
    });

    it("writes UTC as an offset and ISO digits whatever the locale", () => {
      const utc = new LuxonAdapter({ timeZone: "UTC", locale: "ar-EG" });
      expect(utc.toISO(Date.UTC(2026, 11, 8, 14))).toBe("2026-12-08T14:00:00+00:00");
    });
  });

  describe("weekDayShortName", () => {
    it("maps week day numbers 0-6 to short names", () => {
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      names.forEach((name, index) => {
        expect(adapter.weekDayShortName(index)).toBe(name);
      });
    });
  });

  describe("monthShortName / monthFullName", () => {
    it("returns short month names", () => {
      expect(adapter.monthShortName(new Date(2024, 4, 15))).toBe("May");
      expect(adapter.monthShortName(new Date(2024, 11, 1))).toBe("Dec");
    });

    it("returns full month names", () => {
      expect(adapter.monthFullName(new Date(2024, 4, 15))).toBe("May");
      expect(adapter.monthFullName(new Date(2024, 11, 1))).toBe("December");
    });
  });

  describe("getters", () => {
    it("getNow returns the current date or the provided timestamp", () => {
      const before = Date.now();
      expect(adapter.getNow().getTime()).toBeGreaterThanOrEqual(before);
      expect(adapter.getNow(1700000000000)).toEqual(new Date(1700000000000));
    });

    it("getEndOfMonth returns the last moment of the month", () => {
      expect(adapter.getEndOfMonth(new Date(2024, 1, 10))).toEqual(new Date(2024, 1, 29, 23, 59, 59, 999));
      expect(adapter.getEndOfMonth(new Date(2024, 0, 10))).toEqual(new Date(2024, 0, 31, 23, 59, 59, 999));
    });

    it("getWeekDay returns the 0-6 day of the week", () => {
      expect(adapter.getWeekDay(DATE)).toBe(3);
    });

    it("getMonthDay returns the day of the month", () => {
      expect(adapter.getMonthDay(DATE)).toBe(15);
    });

    it("getYears and getMonths return the year and month", () => {
      expect(adapter.getYears(DATE)).toBe(2024);
      expect(adapter.getMonths(DATE)).toBe(4);
    });

    it("returns time components", () => {
      expect(adapter.getHours(DATE)).toBe(14);
      expect(adapter.getMinutes(DATE)).toBe(30);
      expect(adapter.getSeconds(DATE)).toBe(45);
      expect(adapter.getMilliseconds(DATE)).toBe(123);
    });

    it("getToday returns the start of today", () => {
      const today = adapter.getToday();
      expect(today.getHours()).toBe(0);
      expect(today.getMinutes()).toBe(0);
      expect(today.getSeconds()).toBe(0);
    });

    it("getStartOfDay returns midnight", () => {
      expect(adapter.getStartOfDay(DATE)).toEqual(new Date(2024, 4, 15));
    });

    it("getStartOfMonth returns the first day of the month", () => {
      expect(adapter.getStartOfMonth(DATE)).toEqual(new Date(2024, 4, 1));
    });

    it("getStartOfWeek honors the week start day", () => {
      expect(adapter.getStartOfWeek(DATE)).toEqual(new Date(2024, 4, 13));
      expect(adapter.getStartOfWeek(DATE, 0)).toEqual(new Date(2024, 4, 12));
    });

    it("getEndOfWeek honors the week start day", () => {
      expect(adapter.getEndOfWeek(DATE, 1)).toEqual(new Date(2024, 4, 19, 23, 59, 59, 999));
      expect(adapter.getEndOfWeek(DATE, 0)).toEqual(new Date(2024, 4, 18, 23, 59, 59, 999));
    });

    it("getStartOfYearPeriod returns the period start", () => {
      expect(adapter.getStartOfYearPeriod(DATE, 0)).toEqual(new Date(2024, 0, 1));
      expect(adapter.getStartOfYearPeriod(DATE, 10)).toEqual(new Date(2020, 0, 1));
    });

    it("getDifferenceInMinutes returns the difference in whole minutes", () => {
      expect(adapter.getDifferenceInMinutes(new Date(2024, 4, 15, 10, 0), new Date(2024, 4, 15, 9, 0))).toBe(60);
    });
  });

  describe("setters", () => {
    it("adds time to dates", () => {
      expect(adapter.addYears(DATE, 1)).toEqual(new Date(2025, 4, 15, 14, 30, 45, 123));
      expect(adapter.addDays(DATE, 1)).toEqual(new Date(2024, 4, 16, 14, 30, 45, 123));
      expect(adapter.addDays(DATE, -1)).toEqual(new Date(2024, 4, 14, 14, 30, 45, 123));
      expect(adapter.addHours(DATE, 2)).toEqual(new Date(2024, 4, 15, 16, 30, 45, 123));
      expect(adapter.addMinutes(DATE, 30)).toEqual(new Date(2024, 4, 15, 15, 0, 45, 123));
      expect(adapter.addSeconds(DATE, 15)).toEqual(new Date(2024, 4, 15, 14, 31, 0, 123));
    });

    it("addMonths clamps to the last day of the target month", () => {
      expect(adapter.addMonths(new Date(2024, 0, 31), 1)).toEqual(new Date(2024, 1, 29));
      expect(adapter.addMonths(new Date(2023, 0, 31), 1)).toEqual(new Date(2023, 1, 28));
      expect(adapter.addMonths(DATE, 1)).toEqual(new Date(2024, 5, 15, 14, 30, 45, 123));
    });

    it("sets date components", () => {
      expect(adapter.setYears(DATE, 2020)).toEqual(new Date(2020, 4, 15, 14, 30, 45, 123));
      expect(adapter.setMonths(DATE, 0)).toEqual(new Date(2024, 0, 15, 14, 30, 45, 123));
      expect(adapter.setMonthDay(DATE, 1)).toEqual(new Date(2024, 4, 1, 14, 30, 45, 123));
      expect(adapter.setHours(DATE, 9)).toEqual(new Date(2024, 4, 15, 9, 30, 45, 123));
      expect(adapter.setMinutes(DATE, 0)).toEqual(new Date(2024, 4, 15, 14, 0, 45, 123));
      expect(adapter.setSeconds(DATE, 0)).toEqual(new Date(2024, 4, 15, 14, 30, 0, 123));
      expect(adapter.setMilliseconds(DATE, 999)).toEqual(new Date(2024, 4, 15, 14, 30, 45, 999));
    });
  });

  describe("comparisons", () => {
    const earlier = new Date(2024, 4, 15, 10, 30, 45);
    const same = new Date(2024, 4, 15, 10, 30, 45);
    const later = new Date(2024, 4, 16);

    it("isBefore / isAfter", () => {
      expect(adapter.isBefore(earlier, later)).toBe(true);
      expect(adapter.isBefore(later, earlier)).toBe(false);
      expect(adapter.isAfter(later, earlier)).toBe(true);
      expect(adapter.isAfter(earlier, later)).toBe(false);
    });

    it("isEqual compares exact timestamps", () => {
      expect(adapter.isEqual(earlier, same)).toBe(true);
      expect(adapter.isEqual(earlier, later)).toBe(false);
    });

    it("isValid", () => {
      expect(adapter.isValid(new Date())).toBe(true);
      expect(adapter.isValid(new Date(NaN))).toBe(false);
      expect(adapter.isValid("2024-05-15")).toBe(true);
      expect(adapter.isValid("not a date")).toBe(false);
    });

    it("isMatch", () => {
      expect(adapter.isMatch("15/05/2024", "date")).toBe(true);
      expect(adapter.isMatch("hello", "date")).toBe(false);
    });

    it("isToday", () => {
      expect(adapter.isToday(new Date())).toBe(true);
      expect(adapter.isToday(new Date(2024, 0, 1))).toBe(false);
    });

    it("isSameMonth", () => {
      expect(adapter.isSameMonth(new Date(2024, 4, 1), new Date(2024, 4, 31))).toBe(true);
      expect(adapter.isSameMonth(new Date(2024, 4, 1), new Date(2024, 5, 1))).toBe(false);
    });

    it("isSameDay", () => {
      expect(adapter.isSameDay(new Date(2024, 4, 15, 10), new Date(2024, 4, 15, 23))).toBe(true);
      expect(adapter.isSameDay(new Date(2024, 4, 15), new Date(2024, 4, 16))).toBe(false);
    });

    it("isSameYear", () => {
      expect(adapter.isSameYear(new Date(2024, 0, 1), new Date(2024, 11, 31))).toBe(true);
      expect(adapter.isSameYear(new Date(2024, 0, 1), new Date(2023, 11, 31))).toBe(false);
    });

    it("isSameHour", () => {
      expect(adapter.isSameHour(new Date(2024, 4, 15, 10, 0), new Date(2024, 4, 15, 10, 59))).toBe(true);
      expect(adapter.isSameHour(new Date(2024, 4, 15, 10, 0), new Date(2024, 4, 15, 11, 0))).toBe(false);
    });

    it("isSameMinute", () => {
      expect(adapter.isSameMinute(new Date(2024, 4, 15, 10, 30, 0), new Date(2024, 4, 15, 10, 30, 59))).toBe(true);
      expect(adapter.isSameMinute(new Date(2024, 4, 15, 10, 30, 0), new Date(2024, 4, 15, 10, 31, 0))).toBe(false);
    });

    it("isSameSecond", () => {
      expect(adapter.isSameSecond(new Date(2024, 4, 15, 10, 30, 45), new Date(2024, 4, 15, 10, 30, 45))).toBe(true);
      expect(adapter.isSameSecond(new Date(2024, 4, 15, 10, 30, 45), new Date(2024, 4, 15, 10, 30, 46))).toBe(false);
    });

    it("isSameDate", () => {
      expect(adapter.isSameDate(new Date(2024, 4, 15, 10), new Date(2024, 4, 15, 23, 59))).toBe(true);
      expect(adapter.isSameDate(new Date(2024, 4, 15), new Date(2024, 4, 16))).toBe(false);
    });

    it("isSameDateTime", () => {
      expect(adapter.isSameDateTime(earlier, same)).toBe(true);
      expect(adapter.isSameDateTime(earlier, new Date(2024, 4, 15, 10, 30, 46))).toBe(false);
      expect(adapter.isSameDateTime(earlier, new Date(2024, 4, 16, 10, 30, 45))).toBe(false);
    });

    it("isDateInRange", () => {
      const isSameDate = adapter.isSameDate.bind(adapter);
      const start = new Date(2024, 4, 10);
      const end = new Date(2024, 4, 20);

      expect(adapter.isDateInRange(new Date(2024, 4, 15), isSameDate, start, end)).toBe(true);
      expect(adapter.isDateInRange(start, isSameDate, start, end)).toBe(true);
      expect(adapter.isDateInRange(end, isSameDate, start, end)).toBe(true);
      expect(adapter.isDateInRange(new Date(2024, 4, 21), isSameDate, start, end)).toBe(false);
      expect(adapter.isDateInRange(new Date(2024, 4, 15), isSameDate, start)).toBe(false);
      expect(adapter.isDateInRange(start, isSameDate, start)).toBe(true);
      expect(adapter.isDateInRange(end, isSameDate, undefined, end)).toBe(true);
    });
  });

  describe("formatDistanceToNow", () => {
    afterEach(() => vi.useRealTimers());

    it("returns a relative time string", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2024, 4, 15, 14, 0, 0));

      expect(adapter.formatDistanceToNow(new Date(2024, 4, 15, 13, 59, 55))).toBe("5 seconds ago");
      expect(adapter.formatDistanceToNow(new Date(2024, 4, 15, 13, 0, 0))).toBe("1 hour ago");
    });
  });
});

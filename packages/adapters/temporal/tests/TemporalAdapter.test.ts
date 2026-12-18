import { afterEach, describe, expect, it, vi } from "vitest";

import { TemporalAdapter } from "../src";

const TZ = "Europe/Berlin";
const adapter = new TemporalAdapter({ timeZone: TZ });

/** Wall-clock time in the adapter's zone. */
const at = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0, millisecond = 0) =>
  Temporal.ZonedDateTime.from({ year, month, day, hour, minute, second, millisecond, timeZone: TZ });

const DATE = at(2024, 5, 15, 14, 30, 45, 123); // Wednesday, May 15 2024

describe("TemporalAdapter", () => {
  describe("locale", () => {
    it("defaults to en-GB: day-first dates, 24-hour time, weeks from Monday", () => {
      expect(adapter.locale).toBe("en-GB");
      expect(adapter.weekStartsOn).toBe(1);
      expect(adapter.format(DATE, "dateTimeShort")).toBe("15/05/2024, 14:30");
    });

    it("formats names, dates and times in the given locale", () => {
      const ru = new TemporalAdapter({ locale: "ru", timeZone: TZ });
      expect(ru.weekStartsOn).toBe(1);
      expect(ru.format(DATE, "date")).toBe("15.05.2024");
      expect(ru.format(DATE, "timeShort")).toBe("14:30");
      // standalone month name (nominative) vs. month in a date (genitive)
      expect(ru.format(DATE, "monthLong")).toBe("май");
      expect(ru.format(DATE, "dateShort")).toBe("15 мая");
      expect(ru.format(DATE, "d MMMM")).toBe("15 мая");
      expect(ru.format(DATE, "LLLL")).toBe("май");
      expect(ru.weekDayShortName(1)).toBe("пн");
    });

    it("uses the locale's clock and first day of the week", () => {
      const us = new TemporalAdapter({ locale: "en-US", timeZone: TZ });
      expect(us.weekStartsOn).toBe(0);
      expect(us.format(DATE, "date")).toBe("05/15/2024");
      expect(us.format(DATE, "timeShort")).toBe("2:30 PM");
      expect(us.getStartOfWeek(DATE).equals(at(2024, 5, 12))).toBe(true);
      expect(adapter.getStartOfWeek(DATE).equals(at(2024, 5, 13))).toBe(true);
    });

    it("names the Gregorian month the grid shows where the locale has another calendar", () => {
      // fa defaults to the Persian calendar (15 May is 26 Ordibehesht 1403), th to the Buddhist era
      const fa = new TemporalAdapter({ locale: "fa", timeZone: TZ });
      expect(fa.format(DATE, "monthLong")).toBe("مه");
      expect(fa.format(DATE, "d MMMM yyyy")).toBe("15 مه 2024");
      expect(fa.parse(fa.format(DATE, "date"), "date").toPlainDate().toString()).toBe("2024-05-15");

      const th = new TemporalAdapter({ locale: "th", timeZone: TZ });
      expect(th.format(DATE, "date")).toBe("15/05/2024");
      expect(th.parse("15/05/2024", "date").toPlainDate().toString()).toBe("2024-05-15");

      const ja = new TemporalAdapter({ locale: "ja-JP-u-ca-japanese", timeZone: TZ });
      expect(ja.format(DATE, "date")).toBe("2024/05/15");
    });

    it("lets patterns be overridden with tokens or Intl options", () => {
      const custom = new TemporalAdapter({
        timeZone: TZ,
        formats: { timeShort: "h:mm a", date: { dateStyle: "medium" } },
      });
      expect(custom.format(DATE, "timeShort")).toBe("2:30 pm");
      expect(custom.format(DATE, "date")).toBe("15 May 2024");
    });

    it("withLocale keeps the time zone and pattern overrides", () => {
      const custom = new TemporalAdapter({ timeZone: TZ, formats: { timeShort: "HH.mm" } }).withLocale("ru");
      expect(custom.locale).toBe("ru");
      expect(custom.timeZone).toBe(TZ);
      expect(custom.format(DATE, "timeShort")).toBe("14.30");
      expect(custom.format(DATE, "date")).toBe("15.05.2024");
    });

    it("methods work when destructured", () => {
      const { format, getStartOfWeek } = new TemporalAdapter({ locale: "ru", timeZone: TZ });
      expect(format(DATE, "monthLong")).toBe("май");
      expect(getStartOfWeek(DATE).equals(at(2024, 5, 13))).toBe(true);
    });
  });

  describe("time zones", () => {
    const newYork = adapter.withTimeZone("America/New_York");

    it("reads every date in its own zone", () => {
      // 14:30 in Berlin is 08:30 in New York
      expect(newYork.getHours(DATE)).toBe(8);
      expect(newYork.getStartOfDay(DATE).toString()).toBe("2024-05-15T00:00:00-04:00[America/New_York]");
      expect(newYork.toMillis(DATE)).toBe(DATE.epochMilliseconds);
    });

    it("moves days at its own midnight", () => {
      const lateInBerlin = at(2024, 5, 16, 2); // still May 15 in New York
      expect(adapter.getMonthDay(lateInBerlin)).toBe(16);
      expect(newYork.getMonthDay(lateInBerlin)).toBe(15);
      expect(newYork.isSameDay(lateInBerlin, DATE)).toBe(true);
      expect(adapter.isSameDay(lateInBerlin, DATE)).toBe(false);
    });

    it("keeps wall-clock days across daylight saving changes", () => {
      // clocks go forward on 31 March 2024 in Berlin: that day has 23 hours
      const before = at(2024, 3, 30, 9);
      const after = adapter.addDays(before, 1);
      expect(adapter.getHours(after)).toBe(9);
      expect(adapter.getDifferenceInMinutes(after, before)).toBe(23 * 60);
      expect(adapter.addHours(at(2024, 3, 31, 1), 1).hour).toBe(3);
    });

    it("reads other Temporal values and legacy dates", () => {
      expect(adapter.from(DATE.toInstant()).equals(DATE)).toBe(true);
      expect(adapter.from(DATE.toPlainDateTime()).equals(DATE)).toBe(true);
      expect(adapter.from(Temporal.PlainDate.from("2024-05-15")).equals(at(2024, 5, 15))).toBe(true);
      expect(adapter.from(new Date(DATE.epochMilliseconds)).equals(DATE)).toBe(true);
      expect(adapter.from(DATE.epochNanoseconds).equals(DATE)).toBe(true);
    });

    it("reads timestamps and ISO strings", () => {
      expect(adapter.fromMillis(DATE.epochMilliseconds).equals(DATE)).toBe(true);
      expect(adapter.parseISO("2024-05-15T14:30:45.123").equals(DATE)).toBe(true);
      expect(adapter.parseISO("2024-05-15T12:30:45.123Z").equals(DATE)).toBe(true);
      expect(adapter.parseISO("2024-05-15T08:30:45.123-04:00[America/New_York]").equals(DATE)).toBe(true);
    });

    it("counts dates of other calendars in the ISO one", () => {
      // 15 May 2024 is 7 Iyar 5784: month 8 of the Hebrew year, which began on 9 May (1 Iyar)
      const hebrew = DATE.withCalendar("hebrew");
      expect(adapter.from(hebrew).equals(DATE)).toBe(true);
      expect(adapter.getMonths(hebrew)).toBe(4);
      expect(adapter.getStartOfMonth(hebrew).equals(at(2024, 5, 1))).toBe(true);
      expect(adapter.addMonths(hebrew, 1).equals(at(2024, 6, 15, 14, 30, 45, 123))).toBe(true);
      expect(adapter.from(Temporal.PlainDate.from("2024-05-15[u-ca=persian]")).equals(at(2024, 5, 15))).toBe(true);
      expect(adapter.parseISO("2024-05-15T14:30:45.123+02:00[Europe/Berlin][u-ca=japanese]").equals(DATE)).toBe(true);
    });
  });

  describe("toISO", () => {
    it("writes the time to the second with the offset of the adapter's zone", () => {
      expect(adapter.toISO(DATE)).toBe("2024-05-15T14:30:45+02:00");
      expect(adapter.toISO("2026-12-08T15:00")).toBe("2026-12-08T15:00:00+01:00");
      expect(adapter.withTimeZone("America/New_York").toISO(DATE)).toBe("2024-05-15T08:30:45-04:00");
    });

    it("writes UTC as an offset, without the zone's name", () => {
      expect(adapter.withTimeZone("UTC").toISO(Date.UTC(2026, 11, 8, 14))).toBe("2026-12-08T14:00:00+00:00");
    });
  });

  describe("format", () => {
    it("formats built-in patterns", () => {
      expect(adapter.format(DATE, "dayNum")).toBe("15");
      expect(adapter.format(DATE, "weekdayLong")).toBe("Wednesday");
      expect(adapter.format(DATE, "monthLong")).toBe("May");
      expect(adapter.format(DATE, "month")).toBe("May");
      expect(adapter.format(DATE, "dateTime")).toBe("15/05/2024, 14:30:45");
      expect(adapter.format(DATE, "dateTimeLong")).toBe("15 May 2024 at 14:30");
      expect(adapter.format(DATE, "date")).toBe("15/05/2024");
      expect(adapter.format(DATE, "dateLong")).toBe("15 May 2024");
      expect(adapter.format(DATE, "dateShort")).toBe("15 May");
      expect(adapter.format(DATE, "time")).toBe("14:30:45");
      expect(adapter.format(DATE, "timeShort")).toBe("14:30");
      expect(adapter.format(at(2024, 5, 15, 9, 5), "timeShort")).toBe("09:05");
    });

    it("uses the dateTime pattern by default", () => {
      expect(adapter.format(DATE)).toBe("15/05/2024, 14:30:45");
    });

    it("formats with tokens", () => {
      expect(adapter.format(DATE, "yyyy/MM/dd")).toBe("2024/05/15");
      expect(adapter.format(DATE, "hh:mm a")).toBe("02:30 pm");
      expect(adapter.format(DATE, "MMM d, yyyy")).toBe("May 15, 2024");
      expect(adapter.format(DATE, "EEE dd.MM.yy HH:mm:ss.SSS")).toBe("Wed 15.05.24 14:30:45.123");
      expect(adapter.format(DATE, "'at' H 'o''clock'")).toBe("at 14 o'clock");
    });

    it("accepts timestamps and strings", () => {
      expect(adapter.format("2024-05-15T14:30:00", "yyyy-MM-dd HH:mm")).toBe("2024-05-15 14:30");
      expect(adapter.format(DATE.epochMilliseconds, "date")).toBe("15/05/2024");
    });

    it("tryFormat returns null for invalid dates", () => {
      expect(adapter.tryFormat(DATE, "date")).toBe("15/05/2024");
      expect(adapter.tryFormat("not a date", "date")).toBeNull();
    });
  });

  describe("parse", () => {
    it("parses built-in localized patterns", () => {
      expect(adapter.parse("15/05/2024, 14:30", "dateTimeShort").equals(at(2024, 5, 15, 14, 30))).toBe(true);
      expect(
        new TemporalAdapter({ locale: "de", timeZone: TZ }).parse("15.05.2024", "date").equals(at(2024, 5, 15))
      ).toBe(true);
      const us = new TemporalAdapter({ locale: "en-US", timeZone: TZ });
      expect(us.parse("05/15/2024, 2:30 PM", "dateTimeShort").equals(at(2024, 5, 15, 14, 30))).toBe(true);
    });

    it("parses tokens, month names included", () => {
      expect(adapter.parse("15/05/2024", "dd/MM/yyyy").equals(at(2024, 5, 15))).toBe(true);
      expect(adapter.parse("May 15, 2024", "MMM d, yyyy").equals(at(2024, 5, 15))).toBe(true);
      expect(
        new TemporalAdapter({ locale: "ru", timeZone: TZ }).parse("15 мая 2024", "d MMMM yyyy").equals(at(2024, 5, 15))
      ).toBe(true);
    });

    it("parses the digits the locale writes, and Latin ones", () => {
      for (const locale of ["fa", "ar-EG", "bn", "th-u-nu-thai"]) {
        const local = new TemporalAdapter({ locale, timeZone: TZ });
        const date = at(2024, 5, 15, 14, 30);
        expect(local.format(date, "date")).not.toMatch(/\d/);
        expect(local.parse(local.format(date, "date"), "date").equals(at(2024, 5, 15))).toBe(true);
        expect(local.parse(local.format(date, "dateTimeShort"), "dateTimeShort").equals(date)).toBe(true);
      }
      const ar = new TemporalAdapter({ locale: "ar-EG", timeZone: TZ });
      expect(ar.parse("١٥/٠٥/٢٠٢٤", "dd/MM/yyyy").equals(at(2024, 5, 15))).toBe(true);
      expect(ar.parse("15/05/2024", "dd/MM/yyyy").equals(at(2024, 5, 15))).toBe(true);
    });

    it("tryParse and isMatch reject what does not match or does not exist", () => {
      expect(adapter.tryParse("2024-05-15", "yyyy-MM-dd")?.equals(at(2024, 5, 15))).toBe(true);
      expect(adapter.tryParse("not a date", "dateTimeShort")).toBeNull();
      expect(adapter.tryParse("2024-02-30", "yyyy-MM-dd")).toBeNull();
      expect(adapter.isMatch("15/05/2024", "date")).toBe(true);
      expect(adapter.isMatch("hello", "date")).toBe(false);
    });
  });

  describe("names", () => {
    it("weekday and month names", () => {
      expect([0, 1, 2, 3, 4, 5, 6].map((day) => adapter.weekDayShortName(day))).toEqual([
        "Sun",
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
      ]);
      expect(adapter.monthShortName(at(2024, 12, 1))).toBe("Dec");
      expect(adapter.monthFullName(at(2024, 12, 1))).toBe("December");
    });
  });

  describe("getters", () => {
    it("returns date and time components", () => {
      expect(adapter.getWeekDay(DATE)).toBe(3);
      expect(adapter.getWeekDay(at(2024, 5, 19))).toBe(0);
      expect(adapter.getMonthDay(DATE)).toBe(15);
      expect(adapter.getYears(DATE)).toBe(2024);
      expect(adapter.getMonths(DATE)).toBe(4);
      expect(adapter.getHours(DATE)).toBe(14);
      expect(adapter.getMinutes(DATE)).toBe(30);
      expect(adapter.getSeconds(DATE)).toBe(45);
      expect(adapter.getMilliseconds(DATE)).toBe(123);
    });

    it("start and end of periods", () => {
      expect(adapter.getStartOfDay(DATE).equals(at(2024, 5, 15))).toBe(true);
      expect(adapter.getStartOfMonth(DATE).equals(at(2024, 5, 1))).toBe(true);
      expect(adapter.getEndOfMonth(at(2024, 2, 10)).equals(at(2024, 2, 29, 23, 59, 59, 999))).toBe(true);
      expect(adapter.getStartOfWeek(DATE, 0).equals(at(2024, 5, 12))).toBe(true);
      expect(adapter.getEndOfWeek(DATE, 1).equals(at(2024, 5, 19, 23, 59, 59, 999))).toBe(true);
      expect(adapter.getStartOfYearPeriod(DATE).equals(at(2024, 1, 1))).toBe(true);
      expect(adapter.getStartOfYearPeriod(DATE, 10).equals(at(2020, 1, 1))).toBe(true);
    });

    it("today and now are in the adapter's zone", () => {
      expect(adapter.getNow().timeZoneId).toBe(TZ);
      expect(adapter.getToday().hour).toBe(0);
      expect(adapter.isToday(adapter.getNow())).toBe(true);
    });
  });

  describe("setters", () => {
    it("adds time", () => {
      expect(adapter.addYears(DATE, 1).equals(at(2025, 5, 15, 14, 30, 45, 123))).toBe(true);
      expect(adapter.addDays(DATE, -1).equals(at(2024, 5, 14, 14, 30, 45, 123))).toBe(true);
      expect(adapter.addMinutes(DATE, 30).equals(at(2024, 5, 15, 15, 0, 45, 123))).toBe(true);
      expect(adapter.addSeconds(DATE, 15).equals(at(2024, 5, 15, 14, 31, 0, 123))).toBe(true);
    });

    it("addMonths clamps to the last day of the target month", () => {
      expect(adapter.addMonths(at(2024, 1, 31), 1).equals(at(2024, 2, 29))).toBe(true);
    });

    it("sets components", () => {
      expect(adapter.setYears(DATE, 2020).year).toBe(2020);
      expect(adapter.setMonths(DATE, 0).month).toBe(1);
      expect(adapter.setMonthDay(DATE, 1).day).toBe(1);
      expect(adapter.setHours(DATE, 9).hour).toBe(9);
      expect(adapter.setMinutes(DATE, 0).minute).toBe(0);
      expect(adapter.setSeconds(DATE, 0).second).toBe(0);
      expect(adapter.setMilliseconds(DATE, 999).millisecond).toBe(999);
    });
  });

  describe("comparisons", () => {
    const earlier = at(2024, 5, 15, 10, 30, 45);
    const later = at(2024, 5, 16);

    it("orders and compares moments", () => {
      expect(adapter.isBefore(earlier, later)).toBe(true);
      expect(adapter.isAfter(later, earlier)).toBe(true);
      expect(adapter.isEqual(earlier, at(2024, 5, 15, 10, 30, 45))).toBe(true);
      expect(adapter.isEqual(earlier, earlier.withTimeZone("Asia/Tokyo"))).toBe(true);
    });

    it("isValid", () => {
      expect(adapter.isValid(DATE)).toBe(true);
      expect(adapter.isValid("2024-05-15")).toBe(true);
      expect(adapter.isValid("not a date")).toBe(false);
    });

    it("same period", () => {
      expect(adapter.isSameMonth(at(2024, 5, 1), at(2024, 5, 31))).toBe(true);
      expect(adapter.isSameYear(at(2024, 1, 1), at(2023, 12, 31))).toBe(false);
      expect(adapter.isSameDay(at(2024, 5, 15, 1), at(2024, 5, 15, 23))).toBe(true);
      expect(adapter.isSameHour(at(2024, 5, 15, 10), at(2024, 5, 15, 10, 59))).toBe(true);
      expect(adapter.isSameMinute(at(2024, 5, 15, 10, 30), at(2024, 5, 15, 10, 31))).toBe(false);
      expect(adapter.isSameSecond(earlier, at(2024, 5, 15, 10, 30, 45, 500))).toBe(true);
      expect(adapter.isSameDateTime(earlier, at(2024, 5, 15, 10, 30, 46))).toBe(false);
    });

    it("isDateInRange", () => {
      const { isSameDate } = adapter;
      expect(adapter.isDateInRange(at(2024, 5, 15), isSameDate, at(2024, 5, 10), at(2024, 5, 20))).toBe(true);
      expect(adapter.isDateInRange(at(2024, 5, 21), isSameDate, at(2024, 5, 10), at(2024, 5, 20))).toBe(false);
    });
  });

  describe("formatDistanceToNow", () => {
    afterEach(() => vi.useRealTimers());

    it("returns the largest whole unit", () => {
      vi.useFakeTimers();
      vi.setSystemTime(at(2024, 5, 15, 14).epochMilliseconds);
      expect(adapter.formatDistanceToNow(at(2024, 5, 15, 13))).toBe("1 hour ago");
      expect(adapter.formatDistanceToNow(at(2024, 5, 18, 14))).toBe("in 3 days");
    });
  });
});

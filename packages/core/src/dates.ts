/**
 * Date helpers over a {@link DateAdapter}: compositions of its methods that the calendar
 * and its UI packages share. Each works with any adapter and any date type.
 */
import type { DateAdapter } from "./DateAdapter";
import { atDayMinute, DAY_MINUTES, intlFormat } from "./internal";

/**
 * The same calendar day under another adapter, at its midnight. A view value is a day, not a
 * moment: when the adapter changes (e.g. to another time zone) the calendar keeps showing the
 * day the user saw, though that moment may fall on another day in the new zone.
 */
export function transferDay<TFrom, TTo>(from: DateAdapter<TFrom>, to: DateAdapter<TTo>, date: TFrom): TTo {
  // the first of a month first, so that no step overflows into the next month
  const month = to.setMonths(to.setYears(to.setMonthDay(to.getToday(), 1), from.getYears(date)), from.getMonths(date));
  return to.getStartOfDay(to.setMonthDay(month, from.getMonthDay(date)));
}

/** Whether a day is in the past (before today). */
export function isPastDay<TDate>(dateUtils: DateAdapter<TDate>, date: TDate): boolean {
  return dateUtils.isBefore(date) && !dateUtils.isToday(date);
}

/** Key of a day, stable across times of that day. */
export function getDayKey<TDate>(dateUtils: DateAdapter<TDate>, date: TDate): string {
  return dateUtils.toMillis(dateUtils.getStartOfDay(date)).toString();
}

/**
 * Wall-clock minutes of `date` counted from the start of `origin`'s day: 90 is 01:30 on
 * that day, 1500 is 01:00 the next day, negative is before it. Wall-clock (not elapsed)
 * time, so that a day is always 1440 minutes, including on daylight saving days.
 */
export function toDayMinutes<TDate>(dateUtils: DateAdapter<TDate>, origin: TDate, date: TDate): number {
  const { getStartOfDay, getDifferenceInMinutes, getHours, getMinutes } = dateUtils;
  const days = Math.round(getDifferenceInMinutes(getStartOfDay(date), getStartOfDay(origin)) / DAY_MINUTES);
  return days * DAY_MINUTES + getHours(date) * 60 + getMinutes(date);
}

/** The date at wall-clock `minutes` from the start of `origin`'s day; see {@link toDayMinutes}. */
export function fromDayMinutes<TDate>(dateUtils: DateAdapter<TDate>, origin: TDate, minutes: number): TDate {
  const days = Math.floor(minutes / DAY_MINUTES);
  return atDayMinute(dateUtils, dateUtils.addDays(origin, days), minutes - days * DAY_MINUTES);
}

/**
 * Formats a minute of the day with the adapter's `timeShort` pattern.
 * A fixed date is used so that DST transitions never shift the label.
 */
export function formatTimeOfDay<TDate>(dateUtils: DateAdapter<TDate>, minuteOfDay: number): string {
  const { setYears, setMonths, setMonthDay, setHours, setMinutes, getStartOfDay, getNow } = dateUtils;
  // 1 January 2000: no time zone changes its clocks then
  const day = getStartOfDay(setYears(setMonths(setMonthDay(getNow(), 1), 0), 2000));
  return dateUtils.format(setMinutes(setHours(day, Math.floor(minuteOfDay / 60)), minuteOfDay % 60), "timeShort");
}

/**
 * Default pointer preview label: "13-05-2024, 09:00 - 09:30", with the end's date when the
 * range crosses midnight: "13-05-2024, 22:00 - 14-05-2024, 01:00".
 */
export function formatTimelineRange<TDate>(dateUtils: DateAdapter<TDate>, from: TDate, to: TDate): string {
  const { format } = dateUtils;
  // An end at midnight still belongs to the start's day.
  const endDay = dateUtils.addMinutes(to, -1);
  const toDate = dateUtils.isSameDay(from, endDay) || !dateUtils.isAfter(to, from) ? "" : `${format(to, "date")}, `;
  return `${format(from, "date")}, ${format(from, "timeShort")} - ${toDate}${format(to, "timeShort")}`;
}

/** A whole moment for people to confirm: "Friday 11 December 2026 at 15:00", "пятница, 11 декабря 2026 г. в 15:00". */
export function formatDateTimeLong<TDate>(dateUtils: DateAdapter<TDate>, date: TDate): string {
  return intlFormat(dateUtils, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dateUtils.toMillis(date));
}

/** Whole days, the last one included: "Friday, 11 December", "Friday 11 – Sunday 13 December". */
export function formatDayRange<TDate>(dateUtils: DateAdapter<TDate>, first: TDate, last: TDate): string {
  return intlFormat(dateUtils, { weekday: "long", day: "numeric", month: "long" }).formatRange(
    dateUtils.toMillis(first),
    dateUtils.toMillis(last)
  );
}

/** "December 2026", "декабрь 2026 г.", "2026年12月". */
export function formatMonthYear<TDate>(dateUtils: DateAdapter<TDate>, date: TDate): string {
  return intlFormat(dateUtils, { month: "long", year: "numeric" }).format(dateUtils.toMillis(date));
}

/** A month's name to stand alone, capitalized: "December", "Декабрь", "12月". */
export function formatMonthName<TDate>(dateUtils: DateAdapter<TDate>, date: TDate): string {
  const name = intlFormat(dateUtils, { month: "long" }).format(dateUtils.toMillis(date));
  return name.charAt(0).toLocaleUpperCase(dateUtils.locale) + name.slice(1);
}

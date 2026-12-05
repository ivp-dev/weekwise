import { formatDateTimeLong, type DateAdapter } from "@weekwise/core";

import { atTimeOfDay, getTimeZone, parseIso, toIsoDate, toTimeOfDay } from "./iso";
import { resolveDateTimeInput, type ResolveDateTimeInput } from "./schemas";
import { parseInput } from "./validate";

export interface ResolvedDateTime {
  timeZone: string;
  /** ISO 8601 with the offset of the time zone: "2026-12-11T15:00:00+01:00". */
  iso: string;
  /** The same instant in UTC: "2026-12-11T14:00:00.000Z". */
  utc: string;
  /** Calendar day in the time zone: "2026-12-11". */
  date: string;
  /** Wall-clock time in the time zone: "15:00". */
  time: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** For people, in the locale: "Friday 11 December 2026 at 15:00". */
  label: string;
}

/**
 * An exact date-time from the parts of a request like "next Friday at 3 pm" or "in two weeks":
 * start from `date` or `now`, apply `add`, move to the next `weekday`, set `time`. Calendar
 * arithmetic happens on the wall clock of the adapter's time zone, daylight saving included.
 */
export function resolveDateTime<TDate>(adapter: DateAdapter<TDate>, input: ResolveDateTimeInput): ResolvedDateTime {
  const options = parseInput(resolveDateTimeInput, input);
  const now = options.now === undefined ? adapter.getNow() : parseIso(adapter, options.now, "now");

  let result = options.date === undefined ? now : adapter.getStartOfDay(parseIso(adapter, options.date, "date"));

  const { add } = options;
  if (add) {
    if (add.years) result = adapter.addYears(result, add.years);
    if (add.months) result = adapter.addMonths(result, add.months);
    if (add.weeks) result = adapter.addDays(result, add.weeks * 7);
    if (add.days) result = adapter.addDays(result, add.days);
    if (add.hours) result = adapter.addHours(result, add.hours);
    if (add.minutes) result = adapter.addMinutes(result, add.minutes);
  }

  if (options.weekday !== undefined) {
    const current = adapter.getWeekDay(result);
    let days = (options.weekday - current + 7) % 7;
    if (days === 0 && !options.includeToday) days = 7;
    result = adapter.getStartOfDay(adapter.addDays(result, days));
  }

  if (options.time !== undefined) {
    result = atTimeOfDay(adapter, adapter.getStartOfDay(result), options.time);
  }

  return {
    timeZone: getTimeZone(adapter),
    iso: adapter.toISO(result),
    utc: new Date(adapter.toMillis(result)).toISOString(),
    date: toIsoDate(adapter, result),
    time: toTimeOfDay(adapter, result),
    weekday: adapter.getWeekDay(result),
    label: formatDateTimeLong(adapter, result),
  };
}

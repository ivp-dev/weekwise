/**
 * Helpers shared by the date and calendar modules; not part of the package's API.
 */
import type { DateAdapter } from "./DateAdapter";

/** Wall-clock minutes in a day, whatever the day's length in elapsed time. */
export const DAY_MINUTES = 24 * 60;

/**
 * The wall-clock time `minutes` (0 to a day) after the start of `day`, at a whole minute: 480
 * is 08:00 even on a daylight saving day, when 8 hours of elapsed time read 07:00 or 09:00. A
 * time the clocks skip moves past the gap, as the adapter sets it.
 */
export function atDayMinute<TDate>(dateUtils: DateAdapter<TDate>, day: TDate, minutes: number) {
  const { getStartOfDay, setHours, setMinutes, setSeconds, setMilliseconds } = dateUtils;
  const start = getStartOfDay(day);
  return setMilliseconds(setSeconds(setMinutes(setHours(start, Math.floor(minutes / 60)), minutes % 60), 0), 0);
}

/** `value` moved by `minutes` (as hours and minutes) of elapsed time, at a whole minute. */
export function addMinutesFromStart<TDate>(dateUtils: DateAdapter<TDate>, value: TDate, minutes: number) {
  const { addHours, addMinutes, setSeconds, setMilliseconds } = dateUtils;
  return setMilliseconds(setSeconds(addMinutes(addHours(value, Math.floor(minutes / 60)), minutes % 60), 0), 0);
}

const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * Cached `Intl.DateTimeFormat` for the adapter's locale (English if the runtime does not know
 * it) and time zone. Dates are passed to it as timestamps: `Intl` cannot read every date type.
 */
export function intlFormat<TDate>(
  dateUtils: DateAdapter<TDate>,
  formatOptions: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const { locale } = dateUtils;
  const options = { ...formatOptions, timeZone: dateUtils.timeZone };
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = dateTimeFormats.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat(locale, options);
    } catch {
      formatter = new Intl.DateTimeFormat("en", options);
    }
    dateTimeFormats.set(key, formatter);
  }
  return formatter;
}

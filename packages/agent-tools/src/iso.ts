import type { DateAdapter } from "@weekwise/core";

/** A mistake in the input, worded for the model that sent it: it reads the message and retries. */
export class AgentToolError extends Error {
  override name = "AgentToolError";
}

const pad = (value: number, length = 2) => String(Math.abs(value)).padStart(length, "0");

/** Calendar day of `date` in the adapter's zone: "2026-12-11". */
export function toIsoDate<TDate>(adapter: DateAdapter<TDate>, date: TDate): string {
  return `${pad(adapter.getYears(date), 4)}-${pad(adapter.getMonths(date) + 1)}-${pad(adapter.getMonthDay(date))}`;
}

/** Wall-clock time of `date`: "09:05". */
export function toTimeOfDay<TDate>(adapter: DateAdapter<TDate>, date: TDate): string {
  return `${pad(adapter.getHours(date))}:${pad(adapter.getMinutes(date))}`;
}

/**
 * Reads an ISO 8601 string. One with an offset or `Z` is that instant; one without is a
 * wall-clock time in the adapter's zone. `field` names the input in the error message.
 */
export function parseIso<TDate>(adapter: DateAdapter<TDate>, value: string, field: string): TDate {
  let date: TDate;
  try {
    date = adapter.parseISO(value);
  } catch {
    throw new AgentToolError(
      `${field}: "${value}" is not an ISO 8601 date-time, e.g. "2026-12-11T15:00" or "2026-12-11T15:00:00+01:00".`
    );
  }
  if (!adapter.isValid(date)) {
    throw new AgentToolError(
      `${field}: "${value}" is not an ISO 8601 date-time, e.g. "2026-12-11T15:00" or "2026-12-11T15:00:00+01:00".`
    );
  }
  return date;
}

/** Sets the wall-clock time of a day from "HH:mm". */
export function atTimeOfDay<TDate>(adapter: DateAdapter<TDate>, day: TDate, time: string): TDate {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return adapter.setMilliseconds(adapter.setSeconds(adapter.setMinutes(adapter.setHours(day, hours), minutes), 0), 0);
}

/** The adapter's IANA zone, or the runtime's when the adapter has none. */
export function getTimeZone<TDate>(adapter: DateAdapter<TDate>): string {
  return adapter.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

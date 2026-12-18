import { getOccurrences, parseRecurrenceRule, type DateAdapter, type Recurrence } from "@weekwise/core";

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

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The start and end of an event or a busy period. An all-day one (`allDay`) is read by its
 * days: `start` and `end` are calendar days, "YYYY-MM-DD" (a date-time counts by its day), the
 * end exclusive, as calendars export them; they become midnights in the adapter's zone. `field`
 * names the input in the error messages.
 */
export function parseEventTimes<TDate>(
  adapter: DateAdapter<TDate>,
  event: { start: string; end: string; allDay?: boolean },
  field: string
): { start: TDate; end: TDate } {
  if (!event.allDay) {
    return {
      start: parseIso(adapter, event.start, `${field}.start`),
      end: parseIso(adapter, event.end, `${field}.end`),
    };
  }
  const day = (value: string, name: string) =>
    adapter.getStartOfDay(parseIso(adapter, ISO_DATE.test(value) ? `${value}T00:00` : value, `${field}.${name}`));
  const start = day(event.start, "start");
  const end = day(event.end, "end");
  if (!adapter.isAfter(end, start)) {
    throw new AgentToolError(
      `${field}: an all-day event ends on the day after its last day, e.g. start "2026-12-24" and end "2026-12-26" for two days.`
    );
  }
  return { start, end };
}

/**
 * The rule an event repeats by: its `rrule`, with the `exclude`d starts (for an all-day event a
 * "YYYY-MM-DD" day is its midnight), or `undefined` for an event that does not repeat. `field`
 * names the input in the error messages.
 */
export function parseEventRecurrence<TDate>(
  adapter: DateAdapter<TDate>,
  event: { allDay?: boolean; rrule?: string; exclude?: readonly string[] },
  field: string
): Recurrence<TDate> | undefined {
  if (event.rrule === undefined) return undefined;
  let rule: Recurrence<TDate>;
  try {
    rule = parseRecurrenceRule(adapter, event.rrule);
  } catch (error) {
    throw new AgentToolError(`${field}.rrule: ${(error as Error).message}.`);
  }
  if (!event.exclude?.length) return rule;
  return {
    ...rule,
    exclude: event.exclude.map((value, index) =>
      // an all-day event's excluded day is its midnight
      event.allDay && ISO_DATE.test(value)
        ? adapter.getStartOfDay(parseIso(adapter, `${value}T00:00`, `${field}.exclude[${index}]`))
        : parseIso(adapter, value, `${field}.exclude[${index}]`)
    ),
  };
}

/** Most occurrences one call expands recurring events into: past that, ask for a shorter range. */
export const MAX_OCCURRENCES = 20_000;

/**
 * The times an event or busy period takes in `range` (epoch milliseconds): its own, or with
 * `rrule` each of its occurrences there, less the `exclude`d starts. Without a range a
 * recurring one is its first occurrence alone. `budget.left` counts down the occurrences of
 * the whole call.
 */
export function expandEventTimes<TDate>(
  adapter: DateAdapter<TDate>,
  event: { start: string; end: string; allDay?: boolean; rrule?: string; exclude?: readonly string[] },
  field: string,
  range: [number, number] | null,
  budget: { left: number }
): { start: TDate; end: TDate }[] {
  const times = parseEventTimes(adapter, event, field);
  const rule = parseEventRecurrence(adapter, event, field);
  if (!rule) return [times];
  if (!range) return [times];

  const duration = adapter.getDifferenceInMinutes(times.end, times.start);
  const occurrences = getOccurrences(
    adapter,
    times.start,
    duration,
    rule,
    adapter.fromMillis(range[0]),
    adapter.fromMillis(range[1])
  );
  budget.left -= occurrences.length;
  if (budget.left < 0) {
    throw new AgentToolError(
      `Recurring events repeat more than ${MAX_OCCURRENCES} times in the range: check a shorter period.`
    );
  }
  return occurrences.map(({ start }) => ({ start, end: adapter.addMinutes(start, duration) }));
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

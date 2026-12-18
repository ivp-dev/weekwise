import { formatTimelineRange, type DateAdapter } from "@weekwise/core";

import { AgentToolError, atTimeOfDay, expandEventTimes, getTimeZone, MAX_OCCURRENCES, parseIso } from "./iso";
import { findFreeSlotsInput, INPUT_LIMITS, type FindFreeSlotsInput } from "./schemas";
import { parseInput } from "./validate";

/** Monday–Friday. */
const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];

export interface Slot {
  /** ISO 8601 with the offset of the time zone. */
  start: string;
  end: string;
  /** For people: "11-12-2026, 15:00 - 15:30". */
  label: string;
}

export interface FreeSlotsResult {
  timeZone: string;
  /** Meeting-length slots, earliest first, at most `limit`. */
  slots: Slot[];
  /** Whether more slots fit than `limit` allowed. */
  truncated: boolean;
  /** Free periods at least `duration` long, whole: a slot may start anywhere inside one. */
  windows: Slot[];
}

/** `[start, end)` in epoch milliseconds. */
type Interval = [number, number];

/** Sorts and joins intervals that overlap or touch. */
function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = intervals.toSorted((a, b) => a[0] - b[0]);
  const merged: Interval[] = [];
  for (const [start, end] of sorted) {
    const last = merged.at(-1);
    if (last && start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

/** `window` minus the merged, sorted `busy` intervals. */
function subtract(window: Interval, busy: Interval[]): Interval[] {
  const free: Interval[] = [];
  let cursor = window[0];
  for (const [start, end] of busy) {
    if (end <= cursor) continue;
    if (start >= window[1]) break;
    if (start > cursor) free.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < window[1]) free.push([cursor, window[1]]);
  return free;
}

/**
 * Periods inside `range` the user can work in: whole days, or the working hours of working
 * days. Days are walked on the wall clock of the adapter's zone, so daylight saving days
 * keep their working hours.
 */
function getWorkingWindows<TDate>(
  adapter: DateAdapter<TDate>,
  range: Interval,
  workingHours: FindFreeSlotsInput["workingHours"]
): Interval[] {
  const days = workingHours?.days ?? (workingHours ? DEFAULT_WORKING_DAYS : undefined);
  const windows: Interval[] = [];
  let day = adapter.getStartOfDay(adapter.fromMillis(range[0]));

  while (adapter.toMillis(day) < range[1]) {
    const nextDay = adapter.getStartOfDay(adapter.addDays(day, 1));
    if (!days || days.includes(adapter.getWeekDay(day))) {
      const from = workingHours ? atTimeOfDay(adapter, day, workingHours.start) : day;
      const to = workingHours ? atTimeOfDay(adapter, day, workingHours.end) : nextDay;
      const start = Math.max(adapter.toMillis(from), range[0]);
      const end = Math.min(adapter.toMillis(to), range[1]);
      if (start < end) windows.push([start, end]);
    }
    day = nextDay;
  }
  // without working hours, days follow each other: one free night is one window
  return mergeIntervals(windows);
}

/** First moment at or after `millis` whose wall-clock minute of the day is a multiple of `step`. */
function alignToStep<TDate>(adapter: DateAdapter<TDate>, millis: number, step: number): number {
  const date = adapter.setMilliseconds(adapter.setSeconds(adapter.fromMillis(millis), 0), 0);
  const minuteOfDay = adapter.getHours(date) * 60 + adapter.getMinutes(date);
  let aligned = adapter.toMillis(adapter.addMinutes(date, Math.ceil(minuteOfDay / step) * step - minuteOfDay));
  // seconds past the minute were dropped above: move on by one step if that went back in time
  if (aligned < millis) aligned = adapter.toMillis(adapter.addMinutes(adapter.fromMillis(aligned), step));
  return aligned;
}

/**
 * Free time for a meeting of `duration` minutes in `range`, around everyone's `busy` time
 * (plus `buffer` minutes on each side), within `workingHours` when given. Days, working hours
 * and wall-clock inputs are read in the adapter's time zone.
 */
export function findFreeSlots<TDate>(adapter: DateAdapter<TDate>, input: FindFreeSlotsInput): FreeSlotsResult {
  const options = parseInput(findFreeSlotsInput, input);
  const { duration, step, limit } = options;
  const toMillis = (value: string, field: string) => adapter.toMillis(parseIso(adapter, value, field));

  const range: Interval = [toMillis(options.range.start, "range.start"), toMillis(options.range.end, "range.end")];
  if (range[1] <= range[0]) throw new AgentToolError("range.end must be later than range.start.");
  if (range[1] - range[0] > INPUT_LIMITS.rangeDays * 86_400_000)
    throw new AgentToolError(`range is longer than ${INPUT_LIMITS.rangeDays} days: search a shorter period.`);

  const buffer = options.buffer * 60_000;
  // a recurring busy period counts by its occurrences in the range, and the buffers around it
  const searched: Interval = [range[0] - buffer, range[1] + buffer];
  const budget = { left: MAX_OCCURRENCES };
  const busy = mergeIntervals(
    options.busy.flatMap((item, index) =>
      expandEventTimes(adapter, item, `busy[${index}]`, searched, budget).map((times): Interval => {
        const start = adapter.toMillis(times.start);
        const end = adapter.toMillis(times.end);
        if (end < start) throw new AgentToolError(`busy[${index}]: end is earlier than start.`);
        return [start - buffer, end + buffer];
      })
    )
  );

  const toSlot = ([start, end]: Interval): Slot => {
    const from = adapter.fromMillis(start);
    const to = adapter.fromMillis(end);
    return {
      start: adapter.toISO(from),
      end: adapter.toISO(to),
      label: formatTimelineRange(adapter, from, to),
    };
  };

  const windows = getWorkingWindows(adapter, range, options.workingHours)
    .flatMap((window) => subtract(window, busy))
    .filter(([start, end]) => end - start >= duration * 60_000);

  const slots: Interval[] = [];
  let truncated = false;
  for (const [start, end] of windows) {
    let slotStart = alignToStep(adapter, start, step);
    while (adapter.toMillis(adapter.addMinutes(adapter.fromMillis(slotStart), duration)) <= end) {
      if (slots.length === limit) {
        truncated = true;
        break;
      }
      slots.push([slotStart, adapter.toMillis(adapter.addMinutes(adapter.fromMillis(slotStart), duration))]);
      slotStart = adapter.toMillis(adapter.addMinutes(adapter.fromMillis(slotStart), step));
    }
    if (truncated) break;
  }

  return { timeZone: getTimeZone(adapter), slots: slots.map(toSlot), truncated, windows: windows.map(toSlot) };
}

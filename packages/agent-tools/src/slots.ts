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

/** A time that does not suit everyone, and why. */
export interface AlternativeSlot extends Slot {
  /**
   * When someone is busy: the meeting itself or, with `repeat`, each of the meetings on busy time.
   * `who` is empty where the busy time does not say whose it is.
   */
  conflicts: (Slot & { who: string[] })[];
}

export interface FreeSlotsResult {
  timeZone: string;
  /** Meeting-length slots, earliest first, at most `limit`. */
  slots: Slot[];
  /** Whether more slots fit than `limit` allowed. */
  truncated: boolean;
  /**
   * Free periods at least `duration` long, whole: a slot may start anywhere inside one. Empty with
   * `repeat`: these are the free periods of one week.
   */
  windows: Slot[];
  /**
   * When there are no slots: the times with the fewest meetings nobody can come to, then with the
   * fewest on busy time, then with the fewest people busy, at most MAX_ALTERNATIVES.
   */
  alternatives: AlternativeSlot[];
  /** With `repeat`: how a meeting in one of the slots repeats, as the RRULE of iCalendar. */
  rrule?: string;
}

/** Most times offered when none suits everyone. */
export const MAX_ALTERNATIVES = 5;

/** `[start, end)` in epoch milliseconds. */
type Interval = [number, number];

const DAY = 86_400_000;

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

/** Whether merged, sorted intervals take any of `[start, end)`. */
function overlaps(intervals: Interval[], start: number, end: number): boolean {
  // the first interval that ends after the start
  let low = 0;
  let high = intervals.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (intervals[middle][1] > start) high = middle;
    else low = middle + 1;
  }
  return low < intervals.length && intervals[low][0] < end;
}

/**
 * Moves a time by whole days on the wall clock. Many times of a day are moved, a slot each: where
 * neither day has a change of the clocks they all move by as much, worked out once.
 */
function createDayShift<TDate>(adapter: DateAdapter<TDate>, days: number): (millis: number) => number {
  if (days === 0) return (millis) => millis;
  let from: Interval = [0, 0];
  let shift: number | undefined;
  return (millis) => {
    if (millis < from[0] || millis >= from[1]) {
      const day = adapter.getStartOfDay(adapter.fromMillis(millis));
      const [start, end, movedStart, movedEnd] = [0, 1, days, days + 1].map((count) =>
        adapter.toMillis(adapter.getStartOfDay(adapter.addDays(day, count)))
      );
      from = [start, end];
      shift = end - start === DAY && movedEnd - movedStart === DAY ? movedStart - start : undefined;
    }
    return shift === undefined ? adapter.toMillis(adapter.addDays(adapter.fromMillis(millis), days)) : millis + shift;
  };
}

/** Busy time by whose it is; under `undefined`, the busy time that does not say. */
type BusyByPerson = Map<string | undefined, Interval[]>;

function assertRange(range: Interval, isRepeated: boolean): void {
  if (range[1] <= range[0]) throw new AgentToolError("range.end must be later than range.start.");
  const days = isRepeated ? INPUT_LIMITS.repeatRangeDays : INPUT_LIMITS.rangeDays;
  if (range[1] - range[0] <= days * DAY) return;
  throw new AgentToolError(
    isRepeated
      ? `range is longer than ${days} days: with \`repeat\` it is where the first meeting may be.`
      : `range is longer than ${days} days: search a shorter period.`
  );
}

/**
 * Free time for a meeting of `duration` minutes in `range`, around everyone's `busy` time
 * (plus `buffer` minutes on each side), within `workingHours` when given. With `repeat` the slots
 * are free at each of its meetings. Days, working hours and wall-clock inputs are read in the
 * adapter's time zone.
 */
export function findFreeSlots<TDate>(adapter: DateAdapter<TDate>, input: FindFreeSlotsInput): FreeSlotsResult {
  const options = parseInput(findFreeSlotsInput, input);
  const { step, limit, repeat } = options;
  const duration = options.duration * 60_000;
  const toMillis = (value: string, field: string) => adapter.toMillis(parseIso(adapter, value, field));

  const range: Interval = [toMillis(options.range.start, "range.start"), toMillis(options.range.end, "range.end")];
  assertRange(range, repeat !== undefined);
  /** Days from the first meeting to each of them. */
  const meetingDays = Array.from({ length: repeat?.count ?? 1 }, (_, idx) => idx * 7 * (repeat?.everyWeeks ?? 1));
  const lastDay = meetingDays.at(-1) ?? 0;

  const buffer = options.buffer * 60_000;
  // a recurring busy period counts by its occurrences in the range, and the buffers around it; the
  // last meetings are a day of 25 hours away at most
  const searched: Interval = [range[0] - buffer, range[1] + buffer + (lastDay > 0 ? (lastDay + 1) * DAY : 0)];
  const budget = { left: MAX_OCCURRENCES };
  const busyByPerson: BusyByPerson = new Map();
  options.busy.forEach((item, index) => {
    const times = expandEventTimes(adapter, item, `busy[${index}]`, searched, budget).map((time): Interval => {
      const start = adapter.toMillis(time.start);
      const end = adapter.toMillis(time.end);
      if (end < start) throw new AgentToolError(`busy[${index}]: end is earlier than start.`);
      return [start - buffer, end + buffer];
    });
    for (const person of item.who?.length ? new Set(item.who) : [undefined]) {
      const own = busyByPerson.get(person);
      if (own) own.push(...times);
      else busyByPerson.set(person, [...times]);
    }
  });
  if (busyByPerson.size > INPUT_LIMITS.people + 1) {
    throw new AgentToolError(`busy names more than ${INPUT_LIMITS.people} people in \`who\`: check fewer.`);
  }
  for (const [person, intervals] of busyByPerson) busyByPerson.set(person, mergeIntervals(intervals));
  const busy = mergeIntervals([...busyByPerson.values()].flat());

  const toSlot = ([start, end]: Interval): Slot => {
    const from = adapter.fromMillis(start);
    const to = adapter.fromMillis(end);
    return {
      start: adapter.toISO(from),
      end: adapter.toISO(to),
      label: formatTimelineRange(adapter, from, to),
    };
  };

  /** The starts of the slots inside a window, at the steps of the clock. */
  function* startsIn([start, end]: Interval) {
    for (let millis = alignToStep(adapter, start, step); millis + duration <= end; millis += step * 60_000)
      yield millis;
  }

  const meetings = meetingDays.map((days) => createDayShift(adapter, days));
  const working = getWorkingWindows(adapter, range, options.workingHours);
  const windows = working.flatMap((window) => subtract(window, busy)).filter(([start, end]) => end - start >= duration);

  const findSlots = (): { slots: Interval[]; truncated: boolean } => {
    const slots: Interval[] = [];
    for (const window of windows) {
      for (const start of startsIn(window)) {
        const isFree = meetings.every((shift, idx) => {
          if (idx === 0) return true; // the window is
          const own = shift(start);
          return !overlaps(busy, own, own + duration);
        });
        if (!isFree) continue;
        if (slots.length === limit) return { slots, truncated: true };
        slots.push([start, start + duration]);
      }
    }
    return { slots, truncated: false };
  };

  /** The times to offer when none suits everyone. */
  const findAlternatives = (): AlternativeSlot[] => {
    /** `lost` meetings nobody can come to, as busy time of no one in particular is everyone's. */
    type Candidate = { start: number; conflicts: { start: number; who: string[] }[]; lost: number; people: number };
    const best: Candidate[] = [];
    const isBetter = (a: Candidate, b: Candidate) =>
      (a.lost - b.lost || a.conflicts.length - b.conflicts.length || a.people - b.people) < 0;
    const people = [...busyByPerson].flatMap(([name, intervals]) => (name === undefined ? [] : [{ name, intervals }]));
    const everyone = busyByPerson.get(undefined) ?? [];

    for (const start of working.flatMap((window) => [...startsIn(window)])) {
      const candidate: Candidate = { start, conflicts: [], lost: 0, people: 0 };
      for (const shift of meetings) {
        const own = shift(start);
        if (!overlaps(busy, own, own + duration)) continue;
        const names = people
          .filter(({ intervals }) => overlaps(intervals, own, own + duration))
          .map(({ name }) => name);
        if (overlaps(everyone, own, own + duration)) candidate.lost++;
        candidate.conflicts.push({ start: own, who: names });
        candidate.people += names.length;
      }
      // there is no meeting to offer
      if (candidate.lost === meetings.length) continue;
      const place = best.findIndex((other) => isBetter(candidate, other));
      if (place >= 0) best.splice(place, 0, candidate);
      else best.push(candidate);
      if (best.length > MAX_ALTERNATIVES) best.pop();
    }
    return best.map(({ start, conflicts }) => ({
      ...toSlot([start, start + duration]),
      conflicts: conflicts.map((conflict) => ({
        ...toSlot([conflict.start, conflict.start + duration]),
        who: conflict.who,
      })),
    }));
  };

  const { slots, truncated } = findSlots();
  return {
    timeZone: getTimeZone(adapter),
    slots: slots.map(toSlot),
    truncated,
    windows: repeat ? [] : windows.map(toSlot),
    alternatives: slots.length > 0 ? [] : findAlternatives(),
    ...(repeat && {
      rrule: `FREQ=WEEKLY;${repeat.everyWeeks > 1 ? `INTERVAL=${repeat.everyWeeks};` : ""}COUNT=${repeat.count}`,
    }),
  };
}

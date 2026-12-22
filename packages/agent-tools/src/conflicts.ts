import { formatTimelineRange, type DateAdapter } from "@weekwise/core";

import { AgentToolError, expandEventTimes, getTimeZone, MAX_OCCURRENCES, parseEventTimes, parseIso } from "./iso";
import { detectConflictsInput, INPUT_LIMITS, type DetectConflictsInput } from "./schemas";
import { parseInput } from "./validate";

export interface Conflict {
  /** Ids of the two events, the earlier-starting one first. */
  ids: [string, string];
  /** The time both take, ISO 8601 with the offset of the time zone. */
  start: string;
  end: string;
  /** For people: "11-12-2026, 15:00 - 15:30". */
  label: string;
  minutes: number;
  /** Who is in both events; absent when one of them does not say whose time it takes. */
  who?: string[];
}

export interface ConflictsResult {
  timeZone: string;
  /**
   * Overlapping pairs, by start of the overlap, at most MAX_CONFLICTS. Events that only touch
   * do not conflict.
   */
  conflicts: Conflict[];
  /** Whether more pairs overlap than MAX_CONFLICTS allowed. */
  truncated: boolean;
}

/** Most pairs returned: past that many the list helps no one, and each pair is formatted. */
export const MAX_CONFLICTS = 500;

/**
 * The period recurring events are checked in: `range`, or the one the events that do not recur
 * take; null when there are no recurring events.
 */
function getCheckedRange<TDate>(
  adapter: DateAdapter<TDate>,
  options: ReturnType<typeof parseDetectConflicts>
): [number, number] | null {
  const { events, range } = options;
  if (!events.some((event) => event.rrule !== undefined)) return null;
  if (range) {
    const start = adapter.toMillis(parseIso(adapter, range.start, "range.start"));
    const end = adapter.toMillis(parseIso(adapter, range.end, "range.end"));
    if (end <= start) throw new AgentToolError("range.end must be later than range.start.");
    if (end - start > INPUT_LIMITS.rangeDays * 86_400_000)
      throw new AgentToolError(`range is longer than ${INPUT_LIMITS.rangeDays} days: check a shorter period.`);
    return [start, end];
  }
  const single = events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.rrule === undefined)
    .map(({ event, index }) => parseEventTimes(adapter, event, `events[${index}]`));
  if (single.length === 0) {
    throw new AgentToolError("Every event recurs: give `range`, the period to check them in.");
  }
  return [
    Math.min(...single.map(({ start }) => adapter.toMillis(start))),
    Math.max(...single.map(({ end }) => adapter.toMillis(end))),
  ];
}

const parseDetectConflicts = (input: DetectConflictsInput) => parseInput(detectConflictsInput, input);

/**
 * Who two events both take the time of; `undefined` when one does not say, and so may take
 * anyone's.
 */
function getShared(a: readonly string[] | undefined, b: readonly string[] | undefined): string[] | undefined {
  if (!a?.length || !b?.length) return undefined;
  return [...new Set(a)].filter((name) => b.includes(name));
}

/**
 * Every pair of `events` that overlap in time and may take the time of the same person or room. A recurring event is checked by its occurrences
 * in `range`, or in the period the other events take.
 */
export function detectConflicts<TDate>(adapter: DateAdapter<TDate>, input: DetectConflictsInput): ConflictsResult {
  const options = parseDetectConflicts(input);
  const range = getCheckedRange(adapter, options);
  const budget = { left: MAX_OCCURRENCES };

  const timed = options.events
    .flatMap((event, index) =>
      expandEventTimes(adapter, event, `events[${index}]`, range, budget).map((times) => {
        const start = adapter.toMillis(times.start);
        const end = adapter.toMillis(times.end);
        if (end < start) throw new AgentToolError(`events[${index}] ("${event.id}"): end is earlier than start.`);
        return { id: event.id, who: event.who, start, end };
      })
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const pairs: { ids: [string, string]; start: number; end: number; who?: string[] }[] = [];
  timed.forEach((event, index) => {
    // sorted by start: the events after this one that start before it ends overlap it
    for (const other of timed.slice(index + 1)) {
      if (other.start >= event.end) break;
      const end = Math.min(event.end, other.end);
      if (end <= other.start) continue;
      const shared = getShared(event.who, other.who);
      // at the same time, but of different people
      if (shared?.length === 0) continue;
      pairs.push({ ids: [event.id, other.id], start: other.start, end, ...(shared && { who: shared }) });
    }
  });

  return {
    timeZone: getTimeZone(adapter),
    conflicts: pairs
      .sort((a, b) => a.start - b.start || a.end - b.end)
      .slice(0, MAX_CONFLICTS)
      .map(({ ids, start, end, who }) => {
        const from = adapter.fromMillis(start);
        const to = adapter.fromMillis(end);
        return {
          ids,
          start: adapter.toISO(from),
          end: adapter.toISO(to),
          label: formatTimelineRange(adapter, from, to),
          minutes: Math.round((end - start) / 60_000),
          ...(who && { who }),
        };
      }),
    truncated: pairs.length > MAX_CONFLICTS,
  };
}

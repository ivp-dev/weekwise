import { formatTimelineRange, type DateAdapter } from "@weekwise/core";

import { AgentToolError, getTimeZone, parseIso } from "./iso";
import { detectConflictsInput, type DetectConflictsInput } from "./schemas";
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

/** Every pair of `events` that overlap in time. */
export function detectConflicts<TDate>(adapter: DateAdapter<TDate>, input: DetectConflictsInput): ConflictsResult {
  const { events } = parseInput(detectConflictsInput, input);

  const timed = events
    .map((event, index) => {
      const start = adapter.toMillis(parseIso(adapter, event.start, `events[${index}].start`));
      const end = adapter.toMillis(parseIso(adapter, event.end, `events[${index}].end`));
      if (end < start) throw new AgentToolError(`events[${index}] ("${event.id}"): end is earlier than start.`);
      return { id: event.id, start, end };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const pairs: { ids: [string, string]; start: number; end: number }[] = [];
  timed.forEach((event, index) => {
    // sorted by start: the events after this one that start before it ends overlap it
    for (const other of timed.slice(index + 1)) {
      if (other.start >= event.end) break;
      const end = Math.min(event.end, other.end);
      if (end > other.start) pairs.push({ ids: [event.id, other.id], start: other.start, end });
    }
  });

  return {
    timeZone: getTimeZone(adapter),
    conflicts: pairs
      .sort((a, b) => a.start - b.start || a.end - b.end)
      .slice(0, MAX_CONFLICTS)
      .map(({ ids, start, end }) => {
        const from = adapter.fromMillis(start);
        const to = adapter.fromMillis(end);
        return {
          ids,
          start: adapter.toISO(from),
          end: adapter.toISO(to),
          label: formatTimelineRange(adapter, from, to),
          minutes: Math.round((end - start) / 60_000),
        };
      }),
    truncated: pairs.length > MAX_CONFLICTS,
  };
}

import type { MeasuredEventData } from "./calendar";

/**
 * How much room the calendar has, from the width of its container:
 * `regular`, `compact` (a widget, a side panel) or `narrow` (a phone).
 */
export type CalendarSize = "regular" | "compact" | "narrow";

/** Widest container, in pixels, that gets the compact layout. */
export const COMPACT_MAX_WIDTH = 900;
/** Widest container, in pixels, that gets the narrow layout. */
export const NARROW_MAX_WIDTH = 520;

/** Default height of an hour row of the day/week timeline, per size. */
export const ROW_HEIGHTS: Readonly<Record<CalendarSize, number>> = {
  regular: 60,
  compact: 44,
  narrow: 40,
};

/** Size of a calendar whose container is `width` pixels wide. Not laid out yet (0): `regular`. */
export function getCalendarSize(width: number): CalendarSize {
  if (width <= 0 || width > COMPACT_MAX_WIDTH) return "regular";
  return width > NARROW_MAX_WIDTH ? "compact" : "narrow";
}

/** Part of an event, in pixels, that must be in view for the event to count as visible. */
const MIN_VISIBLE = 12;

export interface HiddenEvents<TValue = unknown, TDate = Date> {
  /** Events above the scrolled timeline, the nearest first. */
  above: MeasuredEventData<TValue, TDate>[];
  /** Events below the scrolled timeline, the nearest first. */
  below: MeasuredEventData<TValue, TDate>[];
}

/**
 * Events of a day column out of view in a timeline scrolled to `scrollTop`, of which
 * `clientHeight` pixels are seen. An event with only a sliver in view counts as hidden.
 */
export function getHiddenEvents<TValue, TDate>(
  events: readonly MeasuredEventData<TValue, TDate>[],
  pxPerMinute: number,
  scrollTop: number,
  clientHeight: number
): HiddenEvents<TValue, TDate> {
  const above: MeasuredEventData<TValue, TDate>[] = [];
  const below: MeasuredEventData<TValue, TDate>[] = [];
  const viewTop = scrollTop + MIN_VISIBLE;
  const viewBottom = scrollTop + clientHeight - MIN_VISIBLE;

  for (const event of events) {
    if ((event.start + event.duration) * pxPerMinute <= viewTop) above.push(event);
    else if (event.start * pxPerMinute >= viewBottom) below.push(event);
  }

  above.sort((a, b) => b.start + b.duration - (a.start + a.duration));
  below.sort((a, b) => a.start - b.start);
  return { above, below };
}

/** Room left above an event scrolled into view, in pixels. */
const REVEAL_MARGIN = 8;

/**
 * Scroll position that brings `event` into a timeline `clientHeight` pixels high: its top
 * near the top of the view when it comes from above, its end near the bottom when it comes
 * from below, never past its top.
 */
export function getRevealScrollTop(
  event: Pick<MeasuredEventData, "start" | "duration">,
  pxPerMinute: number,
  scrollTop: number,
  clientHeight: number
): number {
  const top = event.start * pxPerMinute - REVEAL_MARGIN;
  if (top < scrollTop) return Math.max(top, 0);
  const bottom = (event.start + event.duration) * pxPerMinute + REVEAL_MARGIN;
  return Math.min(top, bottom - clientHeight);
}

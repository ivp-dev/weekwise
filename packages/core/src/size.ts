import type { MeasuredEventData } from "./calendar";
import { getOuterInlineSize, isInFlow } from "./utils/layoutBox";
import LayoutWatcher, { type MeasureScheduler } from "./utils/LayoutWatcher";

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

/** Which children of a calendar's element are its own (the toolbar and the body). */
export type IsOwnPart = (child: Element) => boolean;

/**
 * The page's columns in a calendar element `root`: its children other than the calendar's own
 * (`isOwn`: the toolbar and the body), dialogs and popovers. The calendar's styles lay them out
 * as columns beside the toolbar and the body.
 */
export function getPageColumns(root: Element, isOwn: IsOwnPart): Element[] {
  return [...root.children].filter(
    (child) => !isOwn(child) && child.tagName !== "DIALOG" && !child.hasAttribute("popover")
  );
}

/**
 * Width of a calendar element `root` that is the calendar's own, for {@link getCalendarSize}: its
 * width less the page's columns in it (see {@link getPageColumns}) that take room there, each with
 * its margins. The calendar's padding stays in: it changes with the size, so a width measured
 * inside it would switch the size back and forth at a threshold. 0 while `root` is not laid out.
 */
export function getCalendarWidth(root: Element, isOwn: IsOwnPart): number {
  const width = root.getBoundingClientRect().width;
  if (width <= 0) return 0;
  const view = root.ownerDocument.defaultView;
  let columns = 0;
  for (const column of getPageColumns(root, isOwn)) {
    const style = view?.getComputedStyle(column);
    // hidden, or placed over the calendar: no room taken
    if (isInFlow(style)) columns += getOuterInlineSize(column, style);
  }
  // a column as wide as the calendar leaves it the least room, not none
  return Math.max(width - columns, 1);
}

/** Layout for the calendar's own width in its element `root` (see {@link getCalendarWidth}). */
export function measureCalendarSize(root: Element, isOwn: IsOwnPart): CalendarSize {
  return getCalendarSize(getCalendarWidth(root, isOwn));
}

/**
 * Reports the layout of a calendar element `root` on `update` and whenever its own width may have
 * changed: the element resized, or a page's column in it resized, put in or taken away (another
 * language, say, or a portal of the page's).
 */
export function watchCalendarSize(
  root: Element,
  isOwn: IsOwnPart,
  onSize: (size: CalendarSize) => void,
  schedule?: MeasureScheduler
): LayoutWatcher {
  return new LayoutWatcher({
    root,
    targets: () => [root, ...getPageColumns(root, isOwn)],
    measure: () => onSize(measureCalendarSize(root, isOwn)),
    schedule,
  });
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

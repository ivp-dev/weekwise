/**
 * Moving and resizing events by the keyboard, shared by the UI packages: which change a key
 * makes of an event, under the same limits as the pointer's.
 */
import type { DateAdapter } from "./DateAdapter";
import {
  canCoverDates,
  canResizeInTimeFrame,
  fitsTimeFrameDates,
  getEventDataDayCount,
  isMultiDayRange,
  keepsToDays,
  moveToDay,
  resizeEventDays,
  resolveEventChange,
} from "./calendar";
import type { CalendarView, EventChangeInfo, EventData, EventKey, EventMap, TimeBounds } from "./calendar";
import { formatDayRange, fromDayMinutes } from "./dates";
import { DAY_MINUTES } from "./internal";
import {
  getColumnResources,
  getEventColumnResources,
  moveEventResource,
  type ColumnResource,
  type TimelineColumn,
} from "./resources";
import { ALL_DAYS, isDayShown, type ShownDays } from "./shownDays";
import shallowEqual from "./utils/shallowEqual";

/** What limits the changes of events: the calendar's options. */
export interface EventLimits<TDate> {
  bounds: TimeBounds;
  /** Whether a time frame keeps changes inside `bounds` and out of the past (`timeFrame` is given). */
  preventOutBoundsChanges: boolean;
  /** Whether a change may take an event across midnight. */
  allowAcrossMidnight: boolean;
  canEditDay: (date: TDate) => boolean;
}

/** A change of an event: a day and the minutes into it. */
export interface EventChange<TDate> {
  date: TDate;
  info: EventChangeInfo;
}

/**
 * Whether an event at `date` changed by `info` may be there: every day it covers can be edited,
 * with a time frame it keeps to it as on the timeline (see {@link fitsTimeFrameDates}; an edge left
 * where it was in `original` is not checked), and without `allowAcrossMidnight` it reaches no more
 * days than `original` did (one for a new event or a drop from elsewhere).
 */
export function fitsEventLimits<TDate>(
  dateUtils: DateAdapter<TDate>,
  { date, info }: EventChange<TDate>,
  limits: EventLimits<TDate>,
  original?: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay">
): boolean {
  const { bounds, preventOutBoundsChanges, allowAcrossMidnight, canEditDay } = limits;
  const wasAllDay = original?.allDay ?? false;
  const days = original && !original.allDay ? getEventDataDayCount(dateUtils, original) : 1;
  return (
    canCoverDates(dateUtils, date, info, canEditDay) &&
    (!preventOutBoundsChanges || fitsTimeFrameDates(dateUtils, date, info, bounds, wasAllDay, original)) &&
    (allowAcrossMidnight || keepsToDays(dateUtils, date, info, days, wasAllDay))
  );
}

/** The arrows, as days sideways and steps down. */
const ARROWS = new Map<string, readonly [x: number, y: number]>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
]);

/** Days in a row a move goes over to reach one the event may go to. */
const MAX_SKIPPED_DAYS = 31;

/**
 * The change a key makes of a focused event: Alt with an arrow moves it, Alt and Shift with an arrow
 * moves its end. Left and right go by a day; up and down by `timeStep` on the timeline, by a week in
 * the month view. A move goes over the days and the hours the event may not go to; an end only comes
 * back over them. In a day split into `columns` of resources, a move left or right is to the next
 * one the event is not in yet, from that of `resource`, the card with the focus: its other
 * resources stay. `null` for such a key when the event cannot go there, `undefined` for any other key.
 */
export function getEventKeyChange<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: EventData<unknown, TDate>,
  keys: Pick<KeyboardEvent, "key" | "altKey" | "shiftKey" | "ctrlKey" | "metaKey">,
  options: EventLimits<TDate> & {
    view: CalendarView;
    timeStep: number;
    columns?: readonly TimelineColumn<TDate>[];
    resource?: ColumnResource;
    /** The days shown: a key goes over those that are hidden. */
    shown?: ShownDays;
  }
): EventChange<TDate> | null | undefined {
  const arrow = ARROWS.get(keys.key);
  if (!arrow || !keys.altKey || keys.ctrlKey || keys.metaKey) return undefined;

  const [x, y] = arrow;
  const { view, timeStep } = options;
  const isResize = keys.shiftKey;
  const isTimed = view !== "month" && !event.allDay;
  const origin = dateUtils.getStartOfDay(event.date);
  const start = dateUtils.getHours(event.date) * 60 + dateUtils.getMinutes(event.date);
  const end = start + event.duration;

  // an event out of working hours is not resized on the timeline by the pointer either
  const { preventOutBoundsChanges, bounds } = options;
  if (isResize && isTimed && preventOutBoundsChanges && !canResizeInTimeFrame(dateUtils, event, bounds)) return null;

  /** The event at `[from, to]`, in minutes from the start of its first day. */
  const rangeChange = (from: number, to: number): EventChange<TDate> => {
    const day = Math.floor(from / DAY_MINUTES);
    return {
      date: fromDayMinutes(dateUtils, origin, day * DAY_MINUTES),
      info: { from: from - day * DAY_MINUTES, duration: to - from },
    };
  };

  if (isTimed && y !== 0) {
    const edge = isResize ? end : start;
    // from an edge between two steps to the nearest one in the direction, as the pointer snaps
    const snapped = (y > 0 ? Math.floor(edge / timeStep) : Math.ceil(edge / timeStep)) * timeStep;
    const isWithinDay = !isMultiDayRange([start, end]);
    const goesOver = isResize ? y < 0 : isWithinDay;
    const tries = goesOver ? Math.ceil(DAY_MINUTES / timeStep) : 1;
    for (let step = 1; step <= tries; step++) {
      let next = snapped + y * step * timeStep;
      if (isResize) {
        // a step at least, as by the pointer: one shorter than that, off the steps, grows to it
        if (y > 0) next = Math.max(next, start + timeStep);
        if (next < start + timeStep) return null;
      } else if (isWithinDay && (next < 0 || next + event.duration > DAY_MINUTES)) {
        // as under the pointer, an event within a day stays in it
        return null;
      }
      const change = isResize ? rangeChange(start, next) : rangeChange(next, next + event.duration);
      if (!isResize) {
        // a time the clocks skip is set past the gap, which may be back where the event was
        const moved = resolveEventChange(dateUtils, change.date, change.info).start;
        if (Math.sign(dateUtils.toMillis(moved) - dateUtils.toMillis(event.date)) !== y) continue;
      }
      if (fitsEventLimits(dateUtils, change, options, event)) return change;
    }
    return null;
  }

  const { columns = [], resource } = options;
  if (x !== 0 && !isResize && view === "day" && resource !== undefined) {
    const shown = getColumnResources(columns);
    const own = getEventColumnResources(event.resources, columns);
    for (let idx = shown.indexOf(resource) + x; idx >= 0 && idx < shown.length; idx += x) {
      const to = shown[idx];
      // an event of several resources would lose one there, instead of moving
      if (own.includes(to) || (to === null && own.length > 1)) continue;
      const resources = moveEventResource(event.resources, resource, to);
      const change = { date: origin, info: { from: start, duration: event.duration, resources } };
      return fitsEventLimits(dateUtils, change, options, event) ? change : null;
    }
    return null;
  }

  const days = x !== 0 ? x : view === "month" ? y * 7 : 0;
  if (days === 0) return null;
  const lastDay = getEventDataDayCount(dateUtils, event) - 1;
  const { shown = ALL_DAYS } = options;
  const isShown = (day: number) => isDayShown(dateUtils, dateUtils.addDays(origin, day), shown);
  for (let step = 1; step <= Math.floor(MAX_SKIPPED_DAYS / Math.abs(days)); step++) {
    const shift = days * step;
    // out of sight there: a move would lose the event, an end would seem not to move
    const covered = isResize ? [lastDay] : Array.from({ length: Math.min(lastDay + 1, 7) }, (_, idx) => idx);
    if (!covered.some((day) => isShown(day + shift))) continue;
    let change: EventChange<TDate> | null;
    if (!isResize) {
      change = moveToDay(dateUtils, event, origin, dateUtils.addDays(origin, shift));
    } else if (isTimed) {
      const next = end + shift * DAY_MINUTES;
      change = next < start + timeStep ? null : rangeChange(start, next);
    } else {
      change = resizeEventDays(dateUtils, event, "end", dateUtils.addDays(origin, lastDay + shift));
    }
    if (!change) return null;
    if (fitsEventLimits(dateUtils, change, options, event)) return change;
    // an end only comes back over the days it may not go to
    if (isResize && days > 0) return null;
  }
  return null;
}

/** Whether two states of an event are at the same dates, and of the same resources. */
export function isSameEventRange<TDate>(
  dateUtils: DateAdapter<TDate>,
  left: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay" | "resources">,
  right: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay" | "resources">
): boolean {
  return (
    dateUtils.toMillis(left.date) === dateUtils.toMillis(right.date) &&
    left.duration === right.duration &&
    left.allDay === right.allDay &&
    shallowEqual(left.resources ?? [], right.resources ?? [])
  );
}

/** Whether any of an event is in `range`, as `getViewRange` gives it. */
export function isEventInRange<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "duration">,
  range: { start: TDate; end: TDate }
): boolean {
  const end = dateUtils.addMinutes(event.date, Math.max(event.duration, 1));
  return dateUtils.isBefore(event.date, range.end) && dateUtils.isAfter(end, range.start);
}

/**
 * Where an event is now, to announce after a change by the keyboard: the days of an all-day event,
 * else its time as `formatTime` writes it (the calendar's `pointerPreviewFormat`).
 */
export function formatEventRange<TDate, TContent>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay">,
  formatTime: (start: TDate, end: TDate) => TContent
): TContent | string {
  const from = dateUtils.getHours(event.date) * 60 + dateUtils.getMinutes(event.date);
  const { start, end } = resolveEventChange(dateUtils, event.date, { from, duration: event.duration }, event.allDay);
  return event.allDay ? formatDayRange(dateUtils, start, dateUtils.addDays(end, -1)) : formatTime(start, end);
}

/** A change a key asked the page for, until its `items` have it. */
export interface PendingChange<TDate> {
  /** The event as it was. */
  event: EventData<unknown, TDate>;
  /** Where the key takes it. */
  target: { start: TDate; end: TDate };
  /** What the calendar showed. */
  view: CalendarView;
  viewValue: TDate;
}

/**
 * The event of a change, once `items` have it: the calendar goes to its new dates and keeps the focus
 * on it. `"pending"` until then; `null` when there is nothing to follow any more: the event is gone,
 * or the user has gone on to other dates, and what changes the event later is not the key.
 *
 * `eventMap` has the occurrences of a recurring event only in the dates shown, which the changed one
 * may have left: `buildEvents` gives those of other dates.
 */
export function followChange<TDate>(
  dateUtils: DateAdapter<TDate>,
  { event, target, view, viewValue }: PendingChange<TDate>,
  shown: { view: CalendarView; viewValue: TDate; eventMap: EventMap<unknown, TDate> },
  buildEvents: (range: { start: TDate; end: TDate }) => EventMap<unknown, TDate>
): EventData<unknown, TDate> | "pending" | null {
  const { addDays, getStartOfDay, toMillis } = dateUtils;
  let found = shown.eventMap.get(event.key);
  if (!found && event.occurrence) {
    const range = { start: addDays(getStartOfDay(target.start), -1), end: addDays(getStartOfDay(target.end), 2) };
    found = buildEvents(range).get(event.key);
  }
  if (!found) return null;
  if (!isSameEventRange(dateUtils, event, found)) return found;
  return view === shown.view && toMillis(viewValue) === toMillis(shown.viewValue) ? "pending" : null;
}

/** Whether the focus is in the calendar `root`, but not on the event `key`: the user has gone on. */
export function isFocusElsewhere(root: HTMLElement, key: EventKey): boolean {
  const active = root.ownerDocument.activeElement;
  if (!active || active === root || !root.contains(active)) return false;
  return active.closest<HTMLElement>("[data-key]")?.dataset.key !== String(key);
}

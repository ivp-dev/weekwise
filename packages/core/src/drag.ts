import type { DateAdapter } from "./DateAdapter";
import { isMultiDayRange, moveToDay, placeEventRange, resolveEventChange } from "./calendar";
import type { EventChangeInfo, EventData, EventKey, PlacedRange, ResizeOptions } from "./calendar";
import { addMinutesFromStart, DAY_MINUTES } from "./internal";

/**
 * The type of an event dragged out of a calendar, for drop targets of the page that share its
 * drag and drop store (`dragAndDrop`): the event as {@link WeekwiseEventDragData} JSON.
 */
export const WEEKWISE_EVENT_TYPE = "application/x-weekwise-event";

/** What an event dragged out of a calendar carries as {@link WEEKWISE_EVENT_TYPE}. */
export interface WeekwiseEventDragData {
  key: EventKey;
  /** Start, in milliseconds since the epoch. */
  start: number;
  /** End, in milliseconds since the epoch. */
  end: number;
  allDay: boolean;
  /**
   * Minutes from the start to the point the event was grabbed at, when it was grabbed on a
   * timeline: a timeline it is dropped on keeps that point under the pointer.
   */
  grab?: number;
}

/**
 * The {@link WEEKWISE_EVENT_TYPE} JSON of an event, grabbed `grab` minutes after its start when it
 * was grabbed on a timeline.
 */
export function getEventDragData<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: EventData<unknown, TDate>,
  grab?: number
): string {
  const data: WeekwiseEventDragData = {
    key: event.key,
    start: dateUtils.toMillis(event.date),
    end: dateUtils.toMillis(addMinutesFromStart(dateUtils, event.date, event.duration)),
    allDay: event.allDay,
    ...(grab !== undefined && Number.isFinite(grab) && { grab: Math.min(Math.max(grab, 0), event.duration) }),
  };
  return JSON.stringify(data);
}

/**
 * The event a drag of the page carries as {@link WEEKWISE_EVENT_TYPE}, read from the items of the
 * drag and drop store while it moves; `null` when it carries none, as a drag from another window
 * does until it is dropped.
 */
export function readEventDragData(
  items: ReadonlyArray<Readonly<Record<string, string>>> | undefined
): WeekwiseEventDragData | null {
  const json = items?.find((item) => item[WEEKWISE_EVENT_TYPE] !== undefined)?.[WEEKWISE_EVENT_TYPE];
  if (json === undefined) return null;
  // read on every move of a drag: the same drag is parsed once
  if (lastRead?.json !== json) lastRead = { json, data: parseEventDragData(json) };
  return lastRead.data;
}

let lastRead: { json: string; data: WeekwiseEventDragData | null } | undefined;

function parseEventDragData(json: string): WeekwiseEventDragData | null {
  try {
    const data = JSON.parse(json) as Partial<WeekwiseEventDragData>;
    const valid =
      (typeof data.key === "string" || typeof data.key === "number") &&
      typeof data.start === "number" &&
      typeof data.end === "number" &&
      typeof data.allDay === "boolean" &&
      (data.grab === undefined || typeof data.grab === "number");
    return valid ? (data as WeekwiseEventDragData) : null;
  } catch {
    return null;
  }
}

/**
 * Minutes a drop from elsewhere lasts on the timeline: an event of another calendar keeps its
 * length, an all-day one or anything else lasts `fallback` (`externalDropDuration`).
 */
export function getExternalDropMinutes(data: WeekwiseEventDragData | null, fallback: number): number {
  return data && !data.allDay ? Math.max(1, Math.round((data.end - data.start) / 60_000)) : fallback;
}

/**
 * Where a drop from elsewhere lands on the timeline, the pointer at `pointerMinute` (timeline
 * minutes) of `pointerDay`, as an event moved there would, and whether it can land there. An
 * event of another calendar keeps its length and, grabbed on a timeline, the point it was grabbed
 * at under the pointer, its start on the nearest step. Within one day it stays under the pointer,
 * valid only when all of it is in the day's editable range; across midnight it keeps its days,
 * valid where it may cross days and every day it covers can be edited, never without
 * `acrossMidnight`. Anything else, an event
 * grabbed elsewhere too, starts at the step under the pointer; what is not an event lasts
 * `fallback` (`externalDropDuration`), cut to the day's editable range, and is moved into it. A
 * range that is not valid is where it would be drawn, blocked.
 */
export function placeExternalDrop<TDate>(
  dateUtils: DateAdapter<TDate>,
  data: WeekwiseEventDragData | null,
  fallback: number,
  pointerDay: number,
  pointerMinute: number,
  options: ResizeOptions
): PlacedRange {
  const { timeStep, getFrame, canEditDay } = options;
  const timed = data !== null && !data.allDay;
  const grabbed = timed && data.grab !== undefined;
  // a start on the step under the pointer: rounding a step leaves it there
  const minute = grabbed ? pointerMinute : Math.floor(pointerMinute / timeStep) * timeStep;
  const grab = grabbed ? (data.grab ?? 0) : 0;
  const length = getExternalDropMinutes(data, fallback);

  if (timed) {
    const start = dateUtils.fromMillis(data.start);
    const from = dateUtils.getHours(start) * 60 + dateUtils.getMinutes(start);
    const multiDay = isMultiDayRange([from, from + length]);
    // as the calendar's own event moved: under the pointer, blocked where it does not fit
    const placed = placeEventRange(length, grab, multiDay, pointerDay, minute, options, true);
    // a calendar that keeps events within a day takes none across midnight
    return multiDay && options.acrossMidnight === false ? { ...placed, valid: false } : placed;
  }

  const [frameTop, frameBottom] = getFrame(pointerDay);
  const fits = Math.min(length, frameBottom - frameTop);
  if (canEditDay(pointerDay) && fits > 0) return placeEventRange(fits, grab, false, pointerDay, minute, options);
  // nowhere in the day: under the pointer, blocked
  return { ...placeEventRange(length, grab, false, pointerDay, minute, options, true), valid: false };
}

/**
 * Where a drop from elsewhere lands on the timeline (see {@link placeExternalDrop}); `null` where
 * it cannot.
 */
export function getExternalDropRange<TDate>(
  dateUtils: DateAdapter<TDate>,
  data: WeekwiseEventDragData | null,
  fallback: number,
  pointerDay: number,
  pointerMinute: number,
  options: ResizeOptions
): [number, number] | null {
  const { range, valid } = placeExternalDrop(dateUtils, data, fallback, pointerDay, pointerMinute, options);
  return valid ? range : null;
}

/** Days a drop from elsewhere covers as an all-day event: an all-day event keeps its days, else one. */
export function getExternalDropDays(data: WeekwiseEventDragData | null): number {
  return data?.allDay ? Math.max(1, Math.round((data.end - data.start) / (DAY_MINUTES * 60_000))) : 1;
}

/**
 * Where a drop from elsewhere on a day goes, as it does when an event moves in the month view:
 * an event of another calendar keeps its time of day and its length, an all-day one its days,
 * anything else becomes an all-day event of the day.
 */
export function getExternalDayDrop<TDate>(
  dateUtils: DateAdapter<TDate>,
  data: WeekwiseEventDragData | null
): EventChangeInfo {
  if (data && !data.allDay) {
    const start = dateUtils.fromMillis(data.start);
    const from = dateUtils.getHours(start) * 60 + dateUtils.getMinutes(start);
    return { from, duration: getExternalDropMinutes(data, 0), allDay: false };
  }
  return getExternalAllDayDrop(data);
}

/**
 * Where a drop from elsewhere on the row of all-day events goes: an all-day event from the day,
 * over the days of an all-day event of another calendar, else one.
 */
export function getExternalAllDayDrop(data: WeekwiseEventDragData | null): EventChangeInfo {
  return { from: 0, duration: getExternalDropDays(data) * DAY_MINUTES, allDay: true };
}

/**
 * A drag type of one calendar's own events, which only that calendar moves: calendars that share
 * a drag and drop store take each other's events as drops from elsewhere, by
 * {@link WEEKWISE_EVENT_TYPE}. Random rather than counted, so calendars stay apart even when the
 * page bundles two copies of this package.
 */
export function createEventDragType(): string {
  // crypto.randomUUID needs a secure context: a calendar served over plain http has none
  const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `application/x-weekwise-calendar-${id}`;
}

/**
 * The key of a drag from elsewhere drawn among a view's events where it would land (see
 * `renderExternalDrop`): no event of the calendar has it.
 */
export const EXTERNAL_DROP_KEY = "\u0000weekwise-external-drop";

/**
 * A drag from elsewhere as an event where it would land, at `date` changed by `info`, to be laid
 * out among the calendar's events: an all-day one covers whole days.
 */
export function externalDropEvent<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  info: EventChangeInfo
): EventData<null, TDate> {
  const { start, end, allDay } = resolveEventChange(dateUtils, date, info);
  const duration = allDay
    ? Math.round(dateUtils.getDifferenceInMinutes(end, start) / DAY_MINUTES) * DAY_MINUTES
    : info.duration;
  return { key: EXTERNAL_DROP_KEY, date: start, start: 0, duration, allDay, value: null };
}

/**
 * The key of the calendar's own event drawn where a drag in the month view would move it, while
 * the event itself stays where it is: no event of the calendar has it.
 */
export const MOVE_DROP_KEY = "\u0000weekwise-move-drop";

/**
 * Where the month view's own `event`, grabbed by its day `grabbed`, would move on the day
 * `target` (see `moveToDay`): the change, and the event there under {@link MOVE_DROP_KEY} to be
 * laid out among the calendar's events. `null` when it stays.
 */
export function monthMoveDrop<TValue, TDate>(
  dateUtils: DateAdapter<TDate>,
  event: EventData<TValue, TDate>,
  grabbed: TDate,
  target: TDate
): { date: TDate; info: EventChangeInfo; shown: EventData<TValue, TDate> } | null {
  const move = moveToDay(dateUtils, event, grabbed, target);
  if (!move) return null;
  const { start } = resolveEventChange(dateUtils, move.date, move.info, event.allDay);
  return { ...move, shown: { ...event, key: MOVE_DROP_KEY, date: start } };
}

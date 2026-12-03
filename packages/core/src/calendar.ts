/**
 * Framework-agnostic calendar logic shared by every UI package
 * (@weekwise/react, @weekwise/dom…). Everything here is pure: it only
 * computes values from its arguments through a {@link DateAdapter}.
 */
import type { DateAdapter, WeekDay } from "./DateAdapter";
import arrangeRects, { type LayoutRect } from "./utils/arrangeRects";

export type CalendarView = "day" | "week" | "month";

export type EventKey = string | number;

export interface EventData<TValue = unknown> {
  key: EventKey;
  date: Date;
  /** Start in minutes from the top of the visible timeline. */
  start: number;
  /** Duration in minutes. */
  duration: number;
  value: TValue;
}

export type EventMap<TValue> = Map<EventKey, EventData<TValue>>;

export type EventChangeInfo = {
  /** Start in minutes from the start of the day. */
  from: number;
  /** Duration in minutes. */
  duration: number;
};

export interface MeasuredEventData<TValue = unknown> extends EventData<TValue> {
  /** Position inside the day column, in percent. */
  rect: LayoutRect;
}

export interface EventGroup<TValue = unknown> {
  date: Date;
  events: MeasuredEventData<TValue>[];
}

export interface EventResolvers<TValue> {
  eventTimeFrameResolver?: (item: TValue) => { start: Date; end: Date };
  eventKeyResolver?: (item: TValue) => EventKey;
}

/** Visible hour range of the day/week timeline. */
export interface TimeBounds {
  hourMin: number;
  hourMax: number;
  /** When true, hours outside `hourMin`–`hourMax` are not rendered at all. */
  hideMinMaxTime: boolean;
}

export interface TimeRowData {
  /** Label, e.g. "09:00". */
  time: string;
  /** Hour of the day. */
  value: number;
  /** `[minuteOfDay, label, isOutOfBounds]` for every time step in the hour. */
  steps: [number, string, boolean][];
}

export const MONTH_GRID_DAYS = 42;

/** Aligns a date to the first visible day of the given view. */
export function normalizeViewValue(
  dateUtils: DateAdapter,
  view: CalendarView,
  value: Date = dateUtils.getToday(),
  startWeek: WeekDay
): Date {
  switch (view) {
    case "month":
      return dateUtils.getStartOfMonth(value);
    case "week":
      return dateUtils.getStartOfWeek(value, startWeek);
    case "day":
    default:
      return value;
  }
}

/** Whether `date` falls inside the period shown by `view` at `viewValue`. */
export function isInViewPeriod(
  dateUtils: DateAdapter,
  view: CalendarView,
  viewValue: Date,
  date: Date
): boolean {
  if (view === "day") return dateUtils.isSameDay(date, viewValue);
  if (view === "month") return dateUtils.isSameMonth(date, viewValue);
  const start = dateUtils.getStartOfDay(viewValue);
  return !dateUtils.isBefore(date, start) && dateUtils.isBefore(date, dateUtils.addDays(start, 7));
}

/**
 * View value after switching from `fromView` to `toView`.
 *
 * Aligning the old value directly would drift: a week starting on 30 Nov would
 * open November in the month view. Instead the switch is anchored on today when
 * it is visible, otherwise on the middle of the week or the shown month/day.
 */
export function getViewChangeTarget(
  dateUtils: DateAdapter,
  fromView: CalendarView,
  toView: CalendarView,
  viewValue: Date,
  startWeek: WeekDay
): Date {
  const today = dateUtils.getToday();
  let anchor = viewValue;
  if (isInViewPeriod(dateUtils, fromView, viewValue, today)) {
    anchor = today;
  } else if (fromView === "week") {
    anchor = dateUtils.addDays(dateUtils.getStartOfDay(viewValue), 3);
  }
  return normalizeViewValue(dateUtils, toView, anchor, startWeek);
}

/**
 * Date to show after navigating from `from` by one view step.
 * `direction` 0 keeps the period (used with today's date for "Today").
 */
export function getNavigationTarget(
  dateUtils: DateAdapter,
  view: CalendarView,
  from: Date,
  direction: -1 | 0 | 1,
  startWeek: WeekDay
): Date {
  if (view === "day") {
    return dateUtils.addDays(from, direction);
  }
  if (view === "week") {
    return dateUtils.getStartOfWeek(dateUtils.addDays(from, 7 * direction), startWeek);
  }
  return dateUtils.getStartOfMonth(dateUtils.addMonths(from, direction));
}

function defaultTimeFrameResolver() {
  const start = new Date();
  return {
    start: new Date(start.setHours(1)),
    end: new Date(start.setHours(start.getHours() + 1)),
  };
}

/** Normalizes user items into calendar events keyed by their key. */
export function buildEventMap<TValue>(
  items: readonly TValue[] | undefined,
  resolvers: EventResolvers<TValue>,
  dateUtils: DateAdapter,
  bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">
): EventMap<TValue> {
  const { getMinutes, getHours, getDifferenceInMinutes } = dateUtils;

  return new Map(
    (items ?? []).map((item, idx) => {
      const { start, end } = (resolvers.eventTimeFrameResolver ?? defaultTimeFrameResolver)(item);
      const key = resolvers.eventKeyResolver
        ? resolvers.eventKeyResolver(item)
        : (idx + 1).toString();
      const startMinutes = getMinutes(start);
      const startHours = getHours(start);
      const duration = getDifferenceInMinutes(end, start);

      const startEvent = bounds.hideMinMaxTime
        ? (startHours - bounds.hourMin) * 60 + startMinutes
        : startHours * 60 + startMinutes;

      return [key, { key, date: start, duration, value: item, start: startEvent }] as const;
    })
  );
}

function addMinutesFromStart(dateUtils: DateAdapter, value: Date, minutes: number) {
  const { addHours, addMinutes, setSeconds, setMilliseconds } = dateUtils;
  return setMilliseconds(
    setSeconds(addMinutes(addHours(value, Math.floor(minutes / 60)), minutes % 60), 0),
    0
  );
}

/** Converts a change expressed in minutes into real start/end dates. */
export function getEventTimeFrameFromInfo(
  dateUtils: DateAdapter,
  date: Date,
  info: EventChangeInfo
): readonly [Date, Date] {
  const start = addMinutesFromStart(dateUtils, dateUtils.getStartOfDay(date), info.from);
  const end = addMinutesFromStart(dateUtils, new Date(start), info.duration);
  return [start, end] as const;
}

/**
 * Converts a timeline position (minutes from the top of the visible timeline)
 * into an {@link EventChangeInfo} relative to the start of the day.
 */
export function timelineToChangeInfo(
  top: number,
  height: number,
  bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">
): EventChangeInfo {
  return {
    from: bounds.hideMinMaxTime ? top + bounds.hourMin * 60 : top,
    duration: height,
  };
}

/** Start/end dates of a timeline range, for the pointer preview label. */
export function getTimelineRange(
  dateUtils: DateAdapter,
  date: Date,
  start: number,
  duration: number,
  bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">
): readonly [Date, Date] {
  const { addHours, addMinutes, getStartOfDay, setHours } = dateUtils;
  const minHour = bounds.hideMinMaxTime ? bounds.hourMin : 0;
  const from = addMinutes(
    addHours(setHours(getStartOfDay(date), minHour), Math.floor(start / 60)),
    start % 60
  );
  const to = addMinutes(addHours(from, Math.floor(duration / 60)), duration % 60);
  return [from, to] as const;
}

/** Default pointer preview label: "13-05-2024, 09:00 - 09:30". */
export function formatTimelineRange(dateUtils: DateAdapter, from: Date, to: Date): string {
  const { format } = dateUtils;
  return `${format(from, "date")}, ${format(from, "timeShort")} - ${format(to, "timeShort")}`;
}

/**
 * Current wall-clock time in minutes from the top of the visible timeline.
 * Wall-clock (not elapsed time) so that it matches how events are placed,
 * including on daylight saving days. Negative before a hidden `hourMin`.
 */
function minutesSinceTimelineStart(dateUtils: DateAdapter, bounds: TimeBounds) {
  const now = dateUtils.getNow();
  const minuteOfDay = dateUtils.getHours(now) * 60 + dateUtils.getMinutes(now);
  return minuteOfDay - (bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0);
}

/** Length of the rendered timeline in minutes. */
function timelineLength(bounds: TimeBounds) {
  return bounds.hideMinMaxTime ? (bounds.hourMax - bounds.hourMin) * 60 : 24 * 60;
}

/**
 * Editable range of a day in timeline minutes, `[top, bottom]`.
 * For today the top edge is the current time.
 */
export function getTimeFrame(
  dateUtils: DateAdapter,
  date: Date,
  bounds: TimeBounds
): [number, number] {
  const { hourMin, hourMax, hideMinMaxTime } = bounds;
  let top = hideMinMaxTime ? 0 : hourMin * 60;
  const bottom = hideMinMaxTime ? (hourMax - hourMin) * 60 : hourMax * 60;

  if (dateUtils.isToday(date)) {
    // Today is editable from now on, but never before the frame starts.
    top = Math.max(top, minutesSinceTimelineStart(dateUtils, bounds));
  }

  return [top, bottom];
}

/**
 * Position of the "now" line in timeline minutes, clamped to the rendered
 * timeline, and whether the current time is outside it (before or after).
 */
export function getNowOffset(dateUtils: DateAdapter, bounds: TimeBounds): [number, boolean] {
  const length = timelineLength(bounds);
  const minutes = minutesSinceTimelineStart(dateUtils, bounds);
  const offset = Math.min(Math.max(minutes, 0), length);
  return [offset, minutes < 0 || minutes >= length];
}

/** "9:05" label of the "now" line. */
export function formatNowOffset(offset: number, bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">) {
  const hours = Math.floor((bounds.hideMinMaxTime ? offset + bounds.hourMin * 60 : offset) / 60);
  const minutes = Math.floor(offset % 60);
  return `${hours}:${minutes < 10 ? "0" : ""}${minutes}`;
}

/** Hour rows of the day/week timeline. */
export function buildTimeRows(
  timeStep: number,
  bounds: TimeBounds,
  preventOutBoundsChanges: boolean
): TimeRowData[] {
  const { hourMin, hourMax, hideMinMaxTime } = bounds;
  const rows: TimeRowData[] = Array.from({ length: 24 }, (_, hour) => ({
    time: hour > 9 ? `${hour}:00` : `0${hour}:00`,
    value: hour,
    steps: Array.from({ length: 60 / timeStep }, (_, idx) => {
      const minutes = hour * 60 + idx * timeStep;
      return [
        minutes,
        "",
        preventOutBoundsChanges && (minutes < hourMin * 60 || minutes >= hourMax * 60),
      ] as [number, string, boolean];
    }),
  }));

  return hideMinMaxTime
    ? rows.slice(Math.max(Math.floor(hourMin), 0), Math.min(hourMax, 24))
    : rows;
}

/** Groups events by day and lays out overlapping events side by side. */
export function arrangeEventsByDay<TValue>(
  eventMap: EventMap<TValue>,
  dateUtils: DateAdapter,
  timelineHeight: number
): EventGroup<TValue>[] {
  const groups: { date: Date; events: EventData<TValue>[] }[] = [];
  for (const value of eventMap.values()) {
    const group = groups.find((g) => dateUtils.isSameDate(value.date, g.date));
    if (group) {
      group.events.push(value);
    } else {
      groups.push({ date: value.date, events: [value] });
    }
  }

  return groups.map(({ date, events }) => ({
    date,
    events: arrangeRects(
      events.map((event) => ({ bag: event, height: event.duration, width: 100, x: 0, y: event.start })),
      100,
      timelineHeight
    ).map(({ bag, ...rect }) => ({ ...bag, rect })),
  }));
}

/** Days shown by the day (1) or week (7) view. */
export function getVisibleDays(dateUtils: DateAdapter, view: CalendarView, viewValue: Date): Date[] {
  return Array.from({ length: view === "day" ? 1 : 7 }, (_, idx) => dateUtils.addDays(viewValue, idx));
}

/** 6×7 grid of days for a month, starting on `startWeek`. */
export function getMonthGrid(dateUtils: DateAdapter, month: Date, startWeek: WeekDay): Date[] {
  const gridStart = dateUtils.getStartOfWeek(dateUtils.getStartOfMonth(month), startWeek);
  return Array.from({ length: MONTH_GRID_DAYS }, (_, idx) => dateUtils.addDays(gridStart, idx));
}

/** Short weekday names in display order. */
export function getWeekdayNames(dateUtils: DateAdapter, startWeek: WeekDay): string[] {
  return Array.from({ length: 7 }, (_, idx) => dateUtils.weekDayShortName((startWeek + idx) % 7));
}

/** Key of a day, stable across times of that day. */
export function getDayKey(dateUtils: DateAdapter, date: Date): string {
  return dateUtils.getStartOfDay(date).getTime().toString();
}

/** Events grouped by {@link getDayKey}, sorted by start time. */
export function groupEventsByDay<TValue>(
  eventMap: EventMap<TValue>,
  dateUtils: DateAdapter
): Map<string, EventData<TValue>[]> {
  const map = new Map<string, EventData<TValue>[]>();
  for (const eventData of eventMap.values()) {
    const key = getDayKey(dateUtils, eventData.date);
    const events = map.get(key) ?? [];
    events.push(eventData);
    map.set(key, events);
  }
  for (const events of map.values()) {
    events.sort((left, right) => left.start - right.start);
  }
  return map;
}

/** Toolbar heading: "13 May 2024", "13 - 19 May, 2024" or "May 2024". */
export function getViewHeading(
  dateUtils: DateAdapter,
  view: CalendarView,
  viewValue: Date,
  startWeek: WeekDay
): string {
  const { format, getStartOfWeek, getEndOfWeek, getYears } = dateUtils;

  if (view === "day") {
    return format(viewValue, "dateLong");
  }

  if (view === "week") {
    const start = getStartOfWeek(viewValue, startWeek);
    const end = getEndOfWeek(viewValue, startWeek);
    // 13 - 19 May, 2024
    if (dateUtils.isSameMonth(start, end)) {
      return `${format(start, "dayNum")} - ${format(end, "dayNum")} ${format(start, "monthLong")}, ${getYears(start)}`;
    }
    // 29 Apr - 05 May, 2024
    if (dateUtils.isSameYear(start, end)) {
      return `${format(start, "dayNum")} ${format(start, "month")} - ${format(end, "dayNum")} ${format(
        end,
        "month"
      )}, ${getYears(end)}`;
    }
    // 30 Dec 2024 - 05 Jan, 2025
    return `${format(start, "dayNum")} ${format(start, "month")} ${getYears(start)} - ${format(
      end,
      "dayNum"
    )} ${format(end, "month")}, ${getYears(end)}`;
  }

  return `${format(viewValue, "monthLong")} ${getYears(viewValue)}`;
}

/** Whether a day is in the past (before today). */
export function isPastDay(dateUtils: DateAdapter, date: Date): boolean {
  return dateUtils.isBefore(date) && !dateUtils.isToday(date);
}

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
  /**
   * Whether the event starts / ends in this column. An event that crosses midnight is
   * split into one part per day; `start` and `duration` then describe this day's part,
   * while the event map keeps the whole event.
   */
  isStart: boolean;
  isEnd: boolean;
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

/**
 * Default pointer preview label: "13-05-2024, 09:00 - 09:30", with the end's date when the
 * range crosses midnight: "13-05-2024, 22:00 - 14-05-2024, 01:00".
 */
export function formatTimelineRange(dateUtils: DateAdapter, from: Date, to: Date): string {
  const { format } = dateUtils;
  // An end at midnight still belongs to the start's day.
  const endDay = dateUtils.addMinutes(to, -1);
  const toDate = dateUtils.isSameDay(from, endDay) || to <= from ? "" : `${format(to, "date")}, `;
  return `${format(from, "date")}, ${format(from, "timeShort")} - ${toDate}${format(to, "timeShort")}`;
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

/** Label of the "now" line in the locale's short time format: "09:05", "9:05 AM". */
export function formatNowOffset(
  dateUtils: DateAdapter,
  offset: number,
  bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">
) {
  return formatTimeOfDay(dateUtils, (bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0) + Math.floor(offset));
}

/**
 * Formats a minute of the day with the adapter's `timeShort` pattern.
 * A fixed date is used so that DST transitions never shift the label.
 */
export function formatTimeOfDay(dateUtils: DateAdapter, minuteOfDay: number): string {
  return dateUtils.format(new Date(2000, 0, 1, Math.floor(minuteOfDay / 60), minuteOfDay % 60), "timeShort");
}

/** Hour rows of the day/week timeline. */
export function buildTimeRows(
  dateUtils: DateAdapter,
  timeStep: number,
  bounds: TimeBounds,
  preventOutBoundsChanges: boolean
): TimeRowData[] {
  const { hourMin, hourMax, hideMinMaxTime } = bounds;
  const rows: TimeRowData[] = Array.from({ length: 24 }, (_, hour) => ({
    time: formatTimeOfDay(dateUtils, hour * 60),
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

const DAY_MINUTES = 24 * 60;

/**
 * Wall-clock minutes of `date` counted from the start of `origin`'s day: 90 is 01:30 on
 * that day, 1500 is 01:00 the next day, negative is before it. Wall-clock (not elapsed)
 * time, so that a day is always 1440 minutes, including on daylight saving days.
 */
export function toDayMinutes(dateUtils: DateAdapter, origin: Date, date: Date): number {
  const { getStartOfDay, getDifferenceInMinutes, getHours, getMinutes } = dateUtils;
  const days = Math.round(getDifferenceInMinutes(getStartOfDay(date), getStartOfDay(origin)) / DAY_MINUTES);
  return days * DAY_MINUTES + getHours(date) * 60 + getMinutes(date);
}

/** The date at wall-clock `minutes` from the start of `origin`'s day; see {@link toDayMinutes}. */
export function fromDayMinutes(dateUtils: DateAdapter, origin: Date, minutes: number): Date {
  const days = Math.floor(minutes / DAY_MINUTES);
  const day = dateUtils.getStartOfDay(dateUtils.addDays(origin, days));
  return addMinutesFromStart(dateUtils, day, minutes - days * DAY_MINUTES);
}

/** The part of an event shown in one day column. */
export interface EventSegment {
  dayIndex: number;
  /** Start in minutes from the top of the visible timeline. */
  start: number;
  duration: number;
  /** Whether the event starts / ends in this column. */
  isStart: boolean;
  isEnd: boolean;
}

/**
 * Splits an event, given in {@link toDayMinutes} from the first of `dayCount` days, into
 * one part per day: the first day to midnight, whole days in between, the last day from
 * midnight. Parts outside the visible hours (`hideMinMaxTime`) are cut or left out.
 */
export function splitIntoDays(
  start: number,
  end: number,
  dayCount: number,
  bounds: TimeBounds
): EventSegment[] {
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const length = bounds.hideMinMaxTime ? (bounds.hourMax - bounds.hourMin) * 60 : DAY_MINUTES;
  const firstDay = Math.floor(start / DAY_MINUTES);
  const lastDay = end > start ? Math.ceil(end / DAY_MINUTES) - 1 : firstDay;

  // Within one day: placed as is, like before multi-day events existed.
  if (firstDay === lastDay) {
    if (firstDay < 0 || firstDay >= dayCount) return [];
    return [
      {
        dayIndex: firstDay,
        start: start - firstDay * DAY_MINUTES - offset,
        duration: end - start,
        isStart: true,
        isEnd: true,
      },
    ];
  }

  const segments: EventSegment[] = [];
  for (let day = Math.max(firstDay, 0); day <= Math.min(lastDay, dayCount - 1); day++) {
    const dayStart = day * DAY_MINUTES;
    const top = Math.min(Math.max(Math.max(start, dayStart) - dayStart - offset, 0), length);
    const bottom = Math.min(Math.max(Math.min(end, dayStart + DAY_MINUTES) - dayStart - offset, 0), length);
    if (bottom > top) {
      segments.push({
        dayIndex: day,
        start: top,
        duration: bottom - top,
        isStart: day === firstDay,
        isEnd: day === lastDay,
      });
    }
  }
  return segments;
}

/**
 * Lays out the events of each of `days`, overlapping events side by side. Events that
 * cross midnight appear in every day they cover (see {@link splitIntoDays}).
 */
export function arrangeEventsByDay<TValue>(
  eventMap: EventMap<TValue>,
  dateUtils: DateAdapter,
  timelineHeight: number,
  days: Date[],
  bounds: TimeBounds
): EventGroup<TValue>[] {
  const parts: Omit<MeasuredEventData<TValue>, "rect">[][] = days.map(() => []);
  const origin = days[0];

  if (origin) {
    for (const event of eventMap.values()) {
      const start = toDayMinutes(dateUtils, origin, event.date);
      for (const segment of splitIntoDays(start, start + event.duration, days.length, bounds)) {
        parts[segment.dayIndex].push({
          ...event,
          date: segment.isStart ? event.date : days[segment.dayIndex],
          start: segment.start,
          duration: segment.duration,
          isStart: segment.isStart,
          isEnd: segment.isEnd,
        });
      }
    }
  }

  return days.map((date, idx) => ({
    date,
    events: arrangeRects(
      parts[idx].map((event) => ({ bag: event, height: event.duration, width: 100, x: 0, y: event.start })),
      100,
      timelineHeight
    ).map(({ bag, ...rect }) => ({ ...bag, rect })),
  }));
}

export interface ResizeOptions {
  /** Number of visible days; the event and the pointer are in {@link toDayMinutes} from the first. */
  dayCount: number;
  bounds: TimeBounds;
  timeStep: number;
  /**
   * Whether an edge may be dragged into another day. Off when a time frame cuts the
   * day short: an event across midnight would leave it.
   */
  crossDays: boolean;
  /** Editable range of a day in timeline minutes (`[0, length]` without a time frame). */
  getFrame: (dayIndex: number) => [number, number];
  canEditDay: (dayIndex: number) => boolean;
}

/**
 * New `[start, end]` of an event whose top or bottom edge is dragged to the pointer:
 * `pointerDay` and `pointerMinute` (timeline minutes in that day, snapped). Across days
 * like macOS Calendar: dragging the bottom edge into a later day ends the event there,
 * the first day filling to midnight. Returns `null` where the edge cannot go (a day it
 * would cover cannot be edited), so the caller keeps the last valid range.
 */
export function resizeEventRange(
  event: { start: number; end: number },
  edge: "top" | "bottom",
  pointerDay: number,
  pointerMinute: number,
  options: ResizeOptions
): [number, number] | null {
  const { bounds, timeStep, crossDays, getFrame, canEditDay, dayCount } = options;
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const startDay = Math.floor(event.start / DAY_MINUTES);
  const endDay = event.end > event.start ? Math.ceil(event.end / DAY_MINUTES) - 1 : startDay;
  const edgeDay = edge === "top" ? startDay : endDay;

  let day = crossDays ? pointerDay : edgeDay;
  // The bottom edge cannot pass the start's day, nor the top edge the end's day.
  day = edge === "bottom" ? Math.max(day, startDay) : Math.min(day, endDay);
  // In another day than the pointer's (held back by the rules above), the edge goes as
  // far towards the pointer as it can; without crossDays only the pointer's height counts.
  let minute = day === pointerDay || !crossDays ? pointerMinute : edge === "bottom" ? 0 : Infinity;

  // Keep the edge in the day's editable range, unless the event was already outside it.
  if (day >= 0 && day < dayCount) {
    const [frameTop, frameBottom] = getFrame(day);
    const original = (edge === "top" ? event.start : event.end) - day * DAY_MINUTES - offset;
    const inFrame = original >= frameTop && original <= frameBottom;
    if (day !== edgeDay || inFrame) minute = Math.min(Math.max(minute, frameTop), frameBottom);
  }

  const pointer = day * DAY_MINUTES + offset + minute;
  const range: [number, number] =
    edge === "top"
      ? [Math.min(pointer, event.end - timeStep), event.end]
      : [event.start, Math.max(pointer, event.start + timeStep)];

  const first = Math.max(Math.floor(range[0] / DAY_MINUTES), 0);
  const last = Math.min(Math.ceil(range[1] / DAY_MINUTES) - 1, dayCount - 1);
  for (let idx = first; idx <= last; idx++) {
    if (!canEditDay(idx)) return null;
  }
  return range;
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
/** An event in one day of the month grid; one that crosses midnight is in every day it covers. */
export interface DayEventData<TValue = unknown> extends EventData<TValue> {
  /** Whether the event starts / ends in this day. */
  isStart: boolean;
  isEnd: boolean;
}

/**
 * Groups events by the days they cover, keyed by {@link getDayKey}. An event that crosses
 * midnight is listed in each of its days (an end at midnight does not reach the next day).
 * Each day lists events that span several days first, then the rest by start.
 */
export function groupEventsByDay<TValue>(
  eventMap: EventMap<TValue>,
  dateUtils: DateAdapter
): Map<string, DayEventData<TValue>[]> {
  const map = new Map<string, DayEventData<TValue>[]>();
  for (const eventData of eventMap.values()) {
    const start = dateUtils.getHours(eventData.date) * 60 + dateUtils.getMinutes(eventData.date);
    const end = start + eventData.duration;
    const lastDay = end > start ? Math.ceil(end / DAY_MINUTES) - 1 : 0;
    const firstDate = dateUtils.getStartOfDay(eventData.date);
    for (let day = 0; day <= lastDay; day++) {
      const key = getDayKey(dateUtils, day === 0 ? firstDate : dateUtils.addDays(firstDate, day));
      const events = map.get(key) ?? [];
      events.push({ ...eventData, isStart: day === 0, isEnd: day === lastDay });
      map.set(key, events);
    }
  }
  const spansDays = (event: DayEventData) => !(event.isStart && event.isEnd);
  for (const events of map.values()) {
    events.sort(
      (left, right) =>
        Number(spansDays(right)) - Number(spansDays(left)) ||
        left.date.getTime() - right.date.getTime() ||
        right.duration - left.duration
    );
  }
  return map;
}

/** An event in one week row of the month grid: one bar across the days it covers there. */
export interface MonthBar<TValue = unknown> extends DayEventData<TValue> {
  /** First day of the bar in the week, 0–6. `isStart` / `isEnd` say whether the event starts / ends in this week. */
  column: number;
  /** Number of days the bar covers in the week. */
  span: number;
  /** Row of the bar under the day numbers, from 0. */
  lane: number;
}

export interface MonthWeekLayout<TValue = unknown> {
  /** Bars in lanes below `maxLanes`, the ones to draw. */
  bars: MonthBar<TValue>[];
  /** For each day of the week, the number of events that did not fit into `maxLanes`. */
  hidden: number[];
}

/**
 * Lays out one week row of the month grid: every event that touches the week becomes one
 * bar across its days there, in the lowest lane free on all of them. Events that span
 * several days come first, then the rest by start. An end at midnight does not reach the
 * next day.
 */
export function arrangeMonthWeek<TValue>(
  eventMap: EventMap<TValue>,
  dateUtils: DateAdapter,
  weekDays: Date[],
  maxLanes: number
): MonthWeekLayout<TValue> {
  const dayCount = weekDays.length;
  const hidden = weekDays.map(() => 0);
  const origin = weekDays[0];
  if (!origin) return { bars: [], hidden };

  const items: { bar: Omit<MonthBar<TValue>, "lane">; days: number }[] = [];
  for (const event of eventMap.values()) {
    const start = toDayMinutes(dateUtils, origin, event.date);
    const end = start + event.duration;
    const firstDay = Math.floor(start / DAY_MINUTES);
    const lastDay = end > start ? Math.ceil(end / DAY_MINUTES) - 1 : firstDay;
    if (lastDay < 0 || firstDay >= dayCount) continue;
    const column = Math.max(firstDay, 0);
    items.push({
      bar: {
        ...event,
        column,
        span: Math.min(lastDay, dayCount - 1) - column + 1,
        isStart: firstDay >= 0,
        isEnd: lastDay < dayCount,
      },
      days: lastDay - firstDay + 1,
    });
  }

  items.sort(
    (left, right) =>
      left.bar.column - right.bar.column ||
      Number(right.days > 1) - Number(left.days > 1) ||
      right.days - left.days ||
      left.bar.date.getTime() - right.bar.date.getTime() ||
      right.bar.duration - left.bar.duration
  );

  // lanes[lane][day]: whether the lane is taken on that day
  const lanes: boolean[][] = [];
  const bars: MonthBar<TValue>[] = [];
  for (const { bar } of items) {
    const days = Array.from({ length: bar.span }, (_, idx) => bar.column + idx);
    let lane = lanes.findIndex((taken) => days.every((day) => !taken[day]));
    if (lane < 0) {
      lane = lanes.length;
      lanes.push(weekDays.map(() => false));
    }
    for (const day of days) lanes[lane][day] = true;
    if (lane < maxLanes) {
      bars.push({ ...bar, lane });
    } else {
      for (const day of days) hidden[day]++;
    }
  }
  return { bars, hidden };
}

/**
 * Moves the first or the last day of an event to `target`, keeping its times of day (like
 * dragging a month-view bar by its left or right edge). The edge does not pass the other
 * one: when both end up in one day in the wrong order, the event keeps an hour there.
 * Returns the new start day and range, or `null` when nothing changes.
 */
export function resizeEventDays(
  dateUtils: DateAdapter,
  event: Pick<EventData, "date" | "duration">,
  edge: "start" | "end",
  target: Date
): { date: Date; info: EventChangeInfo } | null {
  const origin = dateUtils.getStartOfDay(event.date);
  const start = toDayMinutes(dateUtils, origin, event.date);
  const end = start + event.duration;
  const lastDay = end > start ? Math.ceil(end / DAY_MINUTES) - 1 : 0;
  const targetDay = Math.round(toDayMinutes(dateUtils, origin, dateUtils.getStartOfDay(target)) / DAY_MINUTES);
  const MIN = 60;

  let [nextStart, nextEnd] = [start, end];
  if (edge === "start") {
    nextStart = Math.min(targetDay, lastDay) * DAY_MINUTES + start;
    if (nextStart >= end) nextStart = end - Math.min(MIN, end - lastDay * DAY_MINUTES);
  } else {
    const endInDay = end - lastDay * DAY_MINUTES;
    nextEnd = Math.max(targetDay, 0) * DAY_MINUTES + endInDay;
    if (nextEnd <= start) nextEnd = start + Math.min(MIN, DAY_MINUTES - start);
  }
  if (nextStart === start && nextEnd === end) return null;

  const dayIndex = Math.floor(nextStart / DAY_MINUTES);
  return {
    date: fromDayMinutes(dateUtils, origin, dayIndex * DAY_MINUTES),
    info: { from: nextStart - dayIndex * DAY_MINUTES, duration: nextEnd - nextStart },
  };
}

const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

/** Cached `Intl.DateTimeFormat` for the adapter's locale (English if the runtime does not know it). */
function intlFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = dateTimeFormats.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat(locale, options);
    } catch {
      formatter = new Intl.DateTimeFormat("en", options);
    }
    dateTimeFormats.set(key, formatter);
  }
  return formatter;
}

/** "December 2026", "декабрь 2026 г.", "2026年12月". */
export function formatMonthYear(dateUtils: DateAdapter, date: Date): string {
  return intlFormat(dateUtils.locale, { month: "long", year: "numeric" }).format(date);
}

/**
 * Toolbar heading in the adapter's locale. Headings are whole phrases whose word order
 * and grammatical case differ between languages, so they come from `Intl` rather than
 * from concatenated adapter patterns:
 * - day: "13 May 2024", "13 мая 2024 г."
 * - week: "13–19 May 2024", "29 Apr – 5 May 2024", "30 Dec 2024 – 5 Jan 2025"
 * - month: "May 2024", "май 2024 г."
 */
export function getViewHeading(
  dateUtils: DateAdapter,
  view: CalendarView,
  viewValue: Date,
  startWeek: WeekDay
): string {
  const { locale } = dateUtils;

  if (view === "day") {
    return intlFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(viewValue);
  }

  if (view === "week") {
    const start = dateUtils.getStartOfWeek(viewValue, startWeek);
    const end = dateUtils.getEndOfWeek(viewValue, startWeek);
    return intlFormat(locale, { day: "numeric", month: "short", year: "numeric" }).formatRange(start, end);
  }

  return formatMonthYear(dateUtils, viewValue);
}

/** Whether a day is in the past (before today). */
export function isPastDay(dateUtils: DateAdapter, date: Date): boolean {
  return dateUtils.isBefore(date) && !dateUtils.isToday(date);
}

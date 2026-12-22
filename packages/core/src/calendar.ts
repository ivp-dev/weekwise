/**
 * Framework-agnostic calendar logic shared by every UI package
 * (@weekwise/react, @weekwise/dom…). Everything here is pure: it only
 * computes values from its arguments through a {@link DateAdapter}.
 */
import type { DateAdapter, WeekDay } from "./DateAdapter";
import { formatMonthYear, formatTimeOfDay, fromDayMinutes, getDayKey, isPastDay, toDayMinutes } from "./dates";
import { addMinutesFromStart, DAY_MINUTES, intlFormat } from "./internal";
import {
  getColumnRuns,
  getEventColumnResources,
  getTimelineColumns,
  type ResourceKey,
  type ResourceOrder,
  type TimelineColumn,
} from "./resources";
import { getOccurrences, parseRecurrenceRule, type Occurrence, type Recurrence } from "./recurrence";
import { HOUR_HEIGHTS, type CalendarSize } from "./size";
import { addShownDays, ALL_DAYS, getViewPeriod, isDayShown, type ShownDays } from "./shownDays";
import arrangeRects, { type LayoutRect } from "./utils/arrangeRects";

/** An event starting this many minutes after another lies on it instead of beside it. */
const NEST_AFTER_MINUTES = 30;

export type CalendarView = "day" | "week" | "month" | "year" | "agenda";

/** Every view, in the order of the view tabs. */
export const ALL_VIEWS: readonly CalendarView[] = Object.freeze(["day", "week", "month", "year", "agenda"]);

/** Options of the day and week views. */
export interface DayWeekViewOptions {
  /** Minutes that drawing, moving and resizing an event snap to. Defaults to `15`. */
  timeStep?: number;
  /** Height of an hour in pixels. Defaults to `60`, `44` in a compact calendar, `40` in a narrow one. */
  hourHeight?: number;
  /** Hides the hours outside the calendar's `timeFrame`. */
  hideMinMaxTime?: boolean;
}

/** Options of the day view. */
export interface DayViewOptions extends DayWeekViewOptions {
  /** Splits the day into a column for each of the calendar's `resources`. */
  resources?: boolean;
}

/** Options of the week view. */
export interface WeekViewOptions extends DayWeekViewOptions {
  /**
   * Shows this many days in a row in place of the whole week, e.g. `3`: from any day, as today's,
   * and the arrows go by as many. Days hidden by the calendar's `hiddenDays` do not count.
   */
  days?: number;
  /**
   * Splits the week into columns of the calendar's `resources`: `"byDay"`, each day into the
   * resources; `"byResource"`, each resource with its whole week.
   */
  resources?: ResourceOrder;
}

/** Options of the month view. `TContent` is what the UI package draws: a React node, a DOM node… */
export interface MonthViewOptions<TValue, TDate, TContent> {
  /**
   * Renders a day in place of its event bars, e.g. a count of events. Gets the events that
   * touch the day, those that span several days first, then by start. Without it the view
   * draws a bar per event.
   */
  renderDay?: (date: TDate, items: TValue[]) => TContent;
  /**
   * A day was clicked, or Enter or Space was pressed on it, outside its events: e.g. to
   * open the day. With it the day cells are buttons.
   */
  onDayClick?: (date: TDate) => void;
  /** Minutes that the start of an event created by a double click is rounded up to. Defaults to `15`. */
  timeStep?: number;
}

/** Options of the year view. `TContent` is what the UI package draws: a React node, a DOM node… */
export interface YearViewOptions<TValue, TDate, TContent> {
  /**
   * Renders the mark under a day's number in place of the dot shown on a day with events, e.g. a
   * count. Gets the events that touch the day, as the month view's `renderDay` does; it is called
   * for days without events too.
   */
  renderDay?: (date: TDate, items: TValue[]) => TContent;
  /**
   * A day was clicked, or Enter or Space was pressed on it. Without it a day opens in the day view,
   * else in the week view, else in the month view, whichever the calendar offers.
   */
  onDayClick?: (date: TDate) => void;
}

/** What the agenda lists at a time, and its arrows go by. */
export type AgendaPeriod = "week" | "month";

/** Options of the agenda view. */
export interface AgendaViewOptions {
  /** Lists a month at a time or a week. Defaults to `"month"`. */
  period?: AgendaPeriod;
  /** Lists the days without events too. Today is listed anyway. */
  emptyDays?: boolean;
}

/**
 * The view a clicked date of `fromView` opens in, among the views offered: the day view, else the
 * week view, else the month view, if it shows a shorter period than `fromView`. Undefined when
 * there is none: a date in the day view opens nowhere. A day of the agenda opens in the day view,
 * else in the week view.
 */
export function getDayTarget(views: readonly CalendarView[], fromView: CalendarView): CalendarView | undefined {
  const shorter = ALL_VIEWS.slice(0, ALL_VIEWS.indexOf(fromView === "agenda" ? "month" : fromView));
  return shorter.find((view) => views.includes(view));
}

/** The view a clicked day of the year view opens in, among the views offered: day, week, then month. */
export function getYearDayTarget(views: readonly CalendarView[]): CalendarView | undefined {
  return getDayTarget(views, "year");
}

/** Days a key moves the focus by in the year view's days: a day sideways, a week up or down. */
export const YEAR_VIEW_KEY_STEPS: Readonly<Record<string, number>> = Object.freeze({
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
});

/** The day of the year view that takes the focus first: today in its year, else 1 January. */
export function getYearFocusDay<TDate>(dateUtils: DateAdapter<TDate>, viewValue: TDate): TDate {
  const today = dateUtils.getToday();
  return dateUtils.isSameYear(today, viewValue) ? today : dateUtils.getStartOfYearPeriod(viewValue);
}

/** The first day of each month of the year shown by the year view at `viewValue`. */
export function getYearMonths<TDate>(dateUtils: DateAdapter<TDate>, viewValue: TDate): TDate[] {
  const start = dateUtils.getStartOfYearPeriod(viewValue);
  return Array.from({ length: 12 }, (_, idx) => dateUtils.addMonths(start, idx));
}

/** The options of each view of a calendar that offers every view: day, week, month, year and agenda. */
export interface ViewsOption<TValue, TDate, TContent> {
  day?: DayViewOptions;
  week?: WeekViewOptions;
  month?: MonthViewOptions<TValue, TDate, TContent>;
  year?: YearViewOptions<TValue, TDate, TContent>;
  agenda?: AgendaViewOptions;
}

/** One list per set of views: the same views give the same list. */
const viewLists = new Map<string, readonly CalendarView[]>([[ALL_VIEWS.join(","), ALL_VIEWS]]);

/**
 * The views given, in the order of the tabs, as one list per set of views: the same views give
 * the same frozen list, which can be compared by identity, e.g. in hook deps.
 */
export function getViewList(has: (view: CalendarView) => boolean): readonly CalendarView[] {
  return internViews(ALL_VIEWS.filter(has));
}

function internViews(names: CalendarView[]): readonly CalendarView[] {
  const key = names.join(",");
  let list = viewLists.get(key);
  if (!list) {
    list = Object.freeze(names);
    viewLists.set(key, list);
  }
  return list;
}

/** The options of a view about time, with their defaults; a view without hours has none hidden. */
export function getViewTimeOptions(
  view: CalendarView,
  views: { day?: DayWeekViewOptions; week?: DayWeekViewOptions; month?: { timeStep?: number } },
  size: CalendarSize
): Required<DayWeekViewOptions> {
  const options: DayWeekViewOptions = (view === "year" || view === "agenda" ? undefined : views[view]) ?? {};
  // keys move the events of the agenda as those of the timeline
  const agendaStep = view === "agenda" ? (views.day?.timeStep ?? views.week?.timeStep) : undefined;
  return {
    timeStep: options.timeStep ?? agendaStep ?? 15,
    hourHeight: options.hourHeight ?? HOUR_HEIGHTS[size],
    hideMinMaxTime: options.hideMinMaxTime ?? false,
  };
}

/**
 * The view to show among the available ones: `view` if it is one of them, else week if
 * available, else the first. `views` must not be empty.
 */
export function resolveView(views: readonly CalendarView[], view: CalendarView | undefined): CalendarView {
  if (view !== undefined && views.includes(view)) return view;
  if (views.includes("week")) return "week";
  const [first] = views;
  if (first === undefined) throw new Error("A calendar needs at least one view");
  return first;
}

export type EventKey = string | number;

export interface EventData<TValue = unknown, TDate = Date> {
  key: EventKey;
  date: TDate;
  /** Start in minutes from the top of the visible timeline. */
  start: number;
  /** Duration in minutes. */
  duration: number;
  /**
   * An all-day event: it covers whole days, from the day of `date` to the day before its end
   * at midnight, and is drawn in the row of all-day events instead of the timeline.
   */
  allDay: boolean;
  /** Set on each occurrence of a recurring event (see {@link EventResolvers.eventRecurrenceResolver}). */
  occurrence?: EventOccurrence<TDate>;
  /** What the event belongs to (see {@link EventResolvers.eventResourceResolver}). */
  resources?: readonly ResourceKey[];
  value: TValue;
}

/**
 * Where an occurrence of a recurring event is in its series. Its event's `key` is
 * `` `${seriesKey}:${index}` ``: one key per occurrence; its `value` is the series' item.
 */
export interface EventOccurrence<TDate = Date> extends Occurrence<TDate> {
  /** The key of the item that recurs. */
  seriesKey: EventKey;
  /** The rule it recurs by, read from RRULE text when it is given as text. */
  recurrence: Recurrence<TDate>;
}

export type EventMap<TValue, TDate = Date> = Map<EventKey, EventData<TValue, TDate>>;

export type EventChangeInfo = {
  /** Start in minutes from the start of the day. */
  from: number;
  /** Duration in minutes. */
  duration: number;
  /**
   * What the event becomes: an all-day event (`true`), dropped in the row above the timeline,
   * or an event at a time of day (`false`), dropped on the timeline. Left out, it stays as it is.
   */
  allDay?: boolean;
  /** Every resource it belongs to then, in a view with their columns. Left out, they stay. */
  resources?: readonly ResourceKey[];
};

export interface MeasuredEventData<TValue = unknown, TDate = Date> extends EventData<TValue, TDate> {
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

export interface EventGroup<TValue = unknown, TDate = Date> {
  date: TDate;
  events: MeasuredEventData<TValue, TDate>[];
}

export interface EventResolvers<TValue, TDate = Date> {
  eventTimeFrameResolver?: (item: TValue) => { start: TDate; end: TDate };
  eventKeyResolver?: (item: TValue) => EventKey;
  /** Whether an item is an all-day event (see {@link EventData.allDay}); none is by default. */
  eventAllDayResolver?: (item: TValue) => boolean;
  /**
   * How an item repeats, if it does: a {@link Recurrence}, or the RRULE text of iCalendar
   * (`"FREQ=WEEKLY;BYDAY=MO,WE"`, see {@link parseRecurrenceRule}). Each occurrence in the
   * dates shown is then an event, with its {@link EventData.occurrence}.
   */
  eventRecurrenceResolver?: (item: TValue) => Recurrence<TDate> | string | null | undefined;
  /** What an item belongs to: the id of a resource, or of several. */
  eventResourceResolver?: (item: TValue) => ResourceKey | readonly ResourceKey[] | null | undefined;
}

/**
 * Whether `start` and `end` are both midnights, `end` after `start`: whole days, as an all-day
 * event from 15 May to 17 May is given (15 May 00:00 to 18 May 00:00). For data with no
 * all-day flag: `eventAllDayResolver={(item) => isWholeDays(adapter, item.start, item.end)}`.
 * A midnight in one time zone is not one in another: give such events in the calendar's zone.
 */
export function isWholeDays<TDate>(dateUtils: DateAdapter<TDate>, start: TDate, end: TDate): boolean {
  return (
    dateUtils.isAfter(end, start) &&
    dateUtils.isEqual(start, dateUtils.getStartOfDay(start)) &&
    dateUtils.isEqual(end, dateUtils.getStartOfDay(end))
  );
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

/** Weeks of the month grid: a row each. */
const MONTH_GRID_WEEKS = MONTH_GRID_DAYS / 7;

/** Aligns a date to the first visible day of the given view. */
export function normalizeViewValue<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  value: TDate = dateUtils.getToday(),
  startWeek: WeekDay,
  shown: ShownDays = ALL_DAYS
): TDate {
  const period = getViewPeriod(view, shown);
  switch (period.view) {
    case "year":
      return dateUtils.getStartOfYearPeriod(value);
    case "month":
      return dateUtils.getStartOfMonth(value);
    case "week":
      return period.shown.count === undefined
        ? dateUtils.getStartOfWeek(value, startWeek)
        : getFirstDay(dateUtils, value, shown);
    case "day":
    default:
      return value;
  }
}

/**
 * The first day the week view shows from `value`: of some days in a row, the next one shown for a
 * hidden day, which a view value the page controls may be.
 */
function getFirstDay<TDate>(dateUtils: DateAdapter<TDate>, value: TDate, shown: ShownDays): TDate {
  const day = dateUtils.getStartOfDay(value);
  return shown.count === undefined ? day : addShownDays(dateUtils, day, 0, shown);
}

/** The midnight after the period the week view shows from `start`. */
function getWeekEnd<TDate>(dateUtils: DateAdapter<TDate>, start: TDate, shown: ShownDays): TDate {
  if (shown.count === undefined) return dateUtils.addDays(start, 7);
  return dateUtils.addDays(addShownDays(dateUtils, start, shown.count - 1, shown), 1);
}

/** Whether `date` falls inside the period shown by `view` at `viewValue`. */
export function isInViewPeriod<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  viewValue: TDate,
  date: TDate,
  shown: ShownDays = ALL_DAYS
): boolean {
  const period = getViewPeriod(view, shown);
  if (period.view === "day") return dateUtils.isSameDay(date, viewValue);
  if (period.view === "month") return dateUtils.isSameMonth(date, viewValue);
  if (period.view === "year") return dateUtils.isSameYear(date, viewValue);
  const start = getFirstDay(dateUtils, viewValue, period.shown);
  return !dateUtils.isBefore(date, start) && dateUtils.isBefore(date, getWeekEnd(dateUtils, start, period.shown));
}

/**
 * View value after switching from `fromView` to `toView`.
 *
 * The switch is anchored on the selected day, the day the user last picked, when
 * `fromView` shows it: switching views does not change it. Without one, aligning
 * the old value directly would drift: a week starting on 30 Nov would open November
 * in the month view. Instead the switch is anchored on today when it is visible,
 * otherwise on the middle of the week or the shown month/day.
 */
export function getViewChangeTarget<TDate>(
  dateUtils: DateAdapter<TDate>,
  fromView: CalendarView,
  toView: CalendarView,
  viewValue: TDate,
  startWeek: WeekDay,
  selectedDate?: TDate,
  shown: ShownDays = ALL_DAYS,
  /** The days `fromView` showed, if they are changing. */
  fromShown = shown
): TDate {
  const today = dateUtils.getToday();
  const from = getViewPeriod(fromView, fromShown);
  let anchor = viewValue;
  if (selectedDate !== undefined && isInViewPeriod(dateUtils, fromView, viewValue, selectedDate, fromShown)) {
    anchor = selectedDate;
  } else if (isInViewPeriod(dateUtils, fromView, viewValue, today, fromShown)) {
    anchor = today;
  } else if (from.view === "week" && from.shown.count === undefined) {
    anchor = dateUtils.addDays(dateUtils.getStartOfDay(viewValue), 3);
  }
  return normalizeViewValue(dateUtils, toView, anchor, startWeek, shown);
}

/**
 * `date` moved by one period of `view`: a day, a week or the days shown in its place, a month or a
 * year; the day of the period stays. Days that are hidden are gone over.
 */
export function shiftByView<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  date: TDate,
  direction: -1 | 0 | 1,
  shown: ShownDays = ALL_DAYS
): TDate {
  const period = getViewPeriod(view, shown);
  if (period.view === "day") return direction === 0 ? date : addShownDays(dateUtils, date, direction, shown);
  if (period.view === "week" && period.shown.count !== undefined) {
    return addShownDays(dateUtils, getFirstDay(dateUtils, date, shown), direction * period.shown.count, shown);
  }
  if (period.view === "week") return dateUtils.addDays(date, 7 * direction);
  if (period.view === "year") return dateUtils.addYears(date, direction);
  return dateUtils.addMonths(date, direction);
}

/**
 * Date to show after navigating from `from` by one view step.
 * `direction` 0 keeps the period (used with today's date for "Today").
 */
export function getNavigationTarget<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  from: TDate,
  direction: -1 | 0 | 1,
  startWeek: WeekDay,
  shown: ShownDays = ALL_DAYS
): TDate {
  return normalizeViewValue(dateUtils, view, shiftByView(dateUtils, view, from, direction, shown), startWeek, shown);
}

/**
 * The selected day after navigating by one view step from the period at `viewValue`: the
 * selected day moved by the step, so that the next week keeps its weekday and the next month
 * its day; today for "Today" (`direction` 0). A selected day out of the period shown (e.g. a
 * view value the parent changed) moves the view value instead; so it does where the week view shows
 * some days in a row, which begin at the selected day.
 */
export function getNavigationDay<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  viewValue: TDate,
  selectedDate: TDate,
  direction: -1 | 0 | 1,
  shown: ShownDays = ALL_DAYS
): TDate {
  if (direction === 0) return dateUtils.getToday();
  const isAnyStart = view === "week" && shown.count !== undefined;
  const isSelectedShown = isInViewPeriod(dateUtils, view, viewValue, selectedDate, shown);
  return shiftByView(dateUtils, view, isSelectedShown && !isAnyStart ? selectedDate : viewValue, direction, shown);
}

/** Without a resolver every item is today from 01:00 to 02:00. */
function defaultTimeFrameResolver<TDate>(dateUtils: DateAdapter<TDate>) {
  const start = dateUtils.setHours(dateUtils.getToday(), 1);
  return { start, end: dateUtils.addHours(start, 1) };
}

/**
 * The dates a view shows, from the first day's midnight up to the midnight after the last:
 * the day, the week, the 6-week grid of the month, the weeks of the year's months, or the month or
 * the week of the agenda.
 */
export function getViewRange<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  viewValue: TDate,
  startWeek: WeekDay,
  shown: ShownDays = ALL_DAYS
): { start: TDate; end: TDate } {
  const value = normalizeViewValue(dateUtils, view, viewValue, startWeek, shown);
  if (view === "agenda") return { start: value, end: shiftByView(dateUtils, view, value, 1, shown) };
  switch (view) {
    case "year": {
      const start = dateUtils.getStartOfWeek(value, startWeek);
      const lastMonth = dateUtils.addMonths(value, 11);
      return { start, end: dateUtils.addDays(dateUtils.getStartOfWeek(lastMonth, startWeek), MONTH_GRID_DAYS) };
    }
    case "month": {
      const start = getMonthGridStart(dateUtils, value, startWeek, shown);
      return { start, end: dateUtils.addDays(start, MONTH_GRID_DAYS) };
    }
    case "week":
    case "day":
    default: {
      const start = dateUtils.getStartOfDay(value);
      return { start, end: view === "week" ? getWeekEnd(dateUtils, start, shown) : dateUtils.addDays(start, 1) };
    }
  }
}

/**
 * Normalizes user items into calendar events keyed by their key. A recurring item (see
 * {@link EventResolvers.eventRecurrenceResolver}) is an event for each of its occurrences in
 * `range`, as {@link getViewRange} gives it; with no range, for its first occurrence only.
 */
export function buildEventMap<TValue, TDate>(
  items: readonly TValue[] | undefined,
  resolvers: EventResolvers<TValue, TDate>,
  dateUtils: DateAdapter<TDate>,
  bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">,
  range?: { start: TDate; end: TDate }
): EventMap<TValue, TDate> {
  const { getMinutes, getHours, getDifferenceInMinutes } = dateUtils;
  const map: EventMap<TValue, TDate> = new Map();

  const toEvent = (key: EventKey, date: TDate, duration: number, allDay: boolean, item: TValue) => {
    const startEvent = bounds.hideMinMaxTime
      ? (getHours(date) - bounds.hourMin) * 60 + getMinutes(date)
      : getHours(date) * 60 + getMinutes(date);
    const resource = resolvers.eventResourceResolver?.(item);
    const resources = resource === null || resource === undefined ? [] : [resource].flat();
    return {
      key,
      date,
      duration,
      allDay,
      value: item,
      start: startEvent,
      ...(resolvers.eventResourceResolver && { resources }),
    };
  };

  (items ?? []).forEach((item, idx) => {
    const { start, end } = resolvers.eventTimeFrameResolver
      ? resolvers.eventTimeFrameResolver(item)
      : defaultTimeFrameResolver(dateUtils);
    const key = resolvers.eventKeyResolver ? resolvers.eventKeyResolver(item) : (idx + 1).toString();
    const duration = getDifferenceInMinutes(end, start);
    const allDay = resolvers.eventAllDayResolver?.(item) ?? false;

    const rule = resolvers.eventRecurrenceResolver?.(item);
    if (rule === null || rule === undefined) {
      map.set(key, toEvent(key, start, duration, allDay, item));
      return;
    }

    const recurrence = typeof rule === "string" ? parseRecurrenceRule(dateUtils, rule) : rule;
    const occurrences = range
      ? getOccurrences(dateUtils, start, duration, recurrence, range.start, range.end)
      : [{ index: 0, start }];
    for (const { index, start: occurrenceStart } of occurrences) {
      const occurrenceKey = `${key}:${index}`;
      map.set(occurrenceKey, {
        ...toEvent(occurrenceKey, occurrenceStart, duration, allDay, item),
        occurrence: { seriesKey: key, index, start: occurrenceStart, recurrence },
      });
    }
  });
  return map;
}

/** Converts a change expressed in minutes into real start/end dates. */
export function getEventTimeFrameFromInfo<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  info: EventChangeInfo
): readonly [TDate, TDate] {
  // the start at its row, a wall-clock time; the duration is elapsed time, as the layout draws it
  const start = fromDayMinutes(dateUtils, date, info.from);
  const end = addMinutesFromStart(dateUtils, start, info.duration);
  return [start, end] as const;
}

/**
 * The dates of an event after a change, and whether it is all-day then (`info.allDay`, else
 * `wasAllDay`). An all-day event covers whole days from the day of `date`: as many as
 * `info.duration` rounds to, one at least, so a range of days keeps its days across a daylight
 * saving change. Another event is {@link getEventTimeFrameFromInfo}.
 */
export function resolveEventChange<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  info: EventChangeInfo,
  wasAllDay = false
): { start: TDate; end: TDate; allDay: boolean } {
  const allDay = info.allDay ?? wasAllDay;
  if (!allDay) {
    const [start, end] = getEventTimeFrameFromInfo(dateUtils, date, info);
    return { start, end, allDay };
  }
  const start = dateUtils.getStartOfDay(date);
  const days = Math.max(1, Math.round(info.duration / DAY_MINUTES));
  return { start, end: dateUtils.addDays(start, days), allDay };
}

/**
 * Where an event being moved or resized would be, were it dropped now: the event's content reads
 * it as `part.preview` to show its new time while it is dragged.
 */
export interface EventPreview<TDate = Date> {
  start: TDate;
  end: TDate;
  allDay: boolean;
}

/** The dates of an event as an {@link EventPreview}: an all-day event covers whole days. */
export function getEventPreview<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay">
): EventPreview<TDate> {
  const from = dateUtils.getHours(event.date) * 60 + dateUtils.getMinutes(event.date);
  return resolveEventChange(dateUtils, event.date, { from, duration: event.duration, allDay: event.allDay });
}

/**
 * The {@link EventPreview} of an event drawn as `shown` while a gesture changes it, `original`
 * being the event as it is; `undefined` when the gesture leaves it where it is.
 */
export function getChangedEventPreview<TDate>(
  dateUtils: DateAdapter<TDate>,
  shown: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay"> | undefined,
  original: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay"> | undefined
): EventPreview<TDate> | undefined {
  if (!shown || !original || shown === original) return undefined;
  const same =
    dateUtils.toMillis(shown.date) === dateUtils.toMillis(original.date) &&
    shown.duration === original.duration &&
    shown.allDay === original.allDay;
  return same ? undefined : getEventPreview(dateUtils, shown);
}

/**
 * The {@link EventPreview} of a range of the timeline: `[start, end]` in {@link toDayMinutes}
 * from `origin`, the first visible day.
 */
export function getRangePreview<TDate>(
  dateUtils: DateAdapter<TDate>,
  origin: TDate,
  [start, end]: readonly [number, number]
): EventPreview<TDate> {
  const dayIndex = Math.floor(start / DAY_MINUTES);
  const date = fromDayMinutes(dateUtils, origin, dayIndex * DAY_MINUTES);
  return resolveEventChange(dateUtils, date, { from: start - dayIndex * DAY_MINUTES, duration: end - start });
}

/**
 * Where an event dragged from the day `grabbed` to the day `target` of the month goes: it moves
 * by as many days, its time of day and length kept, whichever of its days it was grabbed by.
 * `null` when it stays.
 */
export function moveToDay<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "duration">,
  grabbed: TDate,
  target: TDate
): { date: TDate; info: EventChangeInfo } | null {
  const shift = toDayMinutes(dateUtils, grabbed, target) / DAY_MINUTES;
  if (shift === 0) return null;
  return {
    date: dateUtils.addDays(dateUtils.getStartOfDay(event.date), shift),
    info: {
      from: dateUtils.getHours(event.date) * 60 + dateUtils.getMinutes(event.date),
      duration: event.duration,
    },
  };
}

/**
 * The one-hour event a double-click on a day of the month creates: from the current time of day,
 * moved to the next `timeStep` as the timeline snaps (now, not before it), and into `frame` when a
 * time frame limits edits. `withinDay` (`allowAcrossMidnight` false) cuts it at midnight.
 */
export function getMonthNewEventInfo<TDate>(
  dateUtils: DateAdapter<TDate>,
  frame?: Pick<TimeBounds, "hourMin" | "hourMax">,
  timeStep = 1,
  withinDay = false
): EventChangeInfo {
  const now = dateUtils.getNow();
  const minute = dateUtils.getHours(now) * 60 + dateUtils.getMinutes(now);
  const step = Math.max(1, timeStep);
  // the last step of the day at most: it starts on the day clicked
  const snapped = Math.min(Math.ceil(minute / step) * step, DAY_MINUTES - step);
  const from = frame ? Math.max(Math.min(snapped, frame.hourMax * 60 - 60), frame.hourMin * 60) : snapped;
  return { from, duration: withinDay ? Math.min(60, DAY_MINUTES - from) : 60 };
}

/**
 * Where an event dropped on the day `target` of the row of all-day events goes. An all-day
 * event moves by as many days as it was dragged: it may be grabbed by any of its days,
 * `grabbed`. Another event becomes all-day from `target`, over as many days as it touches.
 * `resources` are what it belongs to in the column it is dropped on, when they change there (see
 * `moveEventResource`). Returns the change, or `null` when nothing changes.
 */
export function dropInAllDayRow<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "duration" | "allDay">,
  grabbed: TDate,
  target: TDate,
  resources?: readonly ResourceKey[]
): { date: TDate; info: EventChangeInfo } | null {
  const targetDay = dateUtils.getStartOfDay(target);
  const eventDay = dateUtils.getStartOfDay(event.date);
  if (event.allDay) {
    const shift = Math.round(toDayMinutes(dateUtils, dateUtils.getStartOfDay(grabbed), targetDay) / DAY_MINUTES);
    if (shift === 0 && !resources) return null;
    return {
      date: dateUtils.addDays(eventDay, shift),
      info: { from: 0, duration: event.duration, allDay: true, ...(resources && { resources }) },
    };
  }
  const start = toDayMinutes(dateUtils, eventDay, event.date);
  const end = start + event.duration;
  const days = end > start ? Math.ceil(end / DAY_MINUTES) : 1;
  return {
    date: targetDay,
    info: { from: 0, duration: days * DAY_MINUTES, allDay: true, ...(resources && { resources }) },
  };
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
export function getTimelineRange<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  start: number,
  duration: number,
  bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">
): readonly [TDate, TDate] {
  // as getEventTimeFrameFromInfo: the label reads what a drop would report
  return getEventTimeFrameFromInfo(dateUtils, date, timelineToChangeInfo(start, duration, bounds));
}

/**
 * Current wall-clock time in minutes from the top of the visible timeline.
 * Wall-clock (not elapsed time) so that it matches how events are placed,
 * including on daylight saving days. Negative before a hidden `hourMin`.
 */
function minutesSinceTimelineStart<TDate>(dateUtils: DateAdapter<TDate>, bounds: TimeBounds) {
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
export function getTimeFrame<TDate>(dateUtils: DateAdapter<TDate>, date: TDate, bounds: TimeBounds): [number, number] {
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
export function getNowOffset<TDate>(dateUtils: DateAdapter<TDate>, bounds: TimeBounds): [number, boolean] {
  const length = timelineLength(bounds);
  const minutes = minutesSinceTimelineStart(dateUtils, bounds);
  const offset = Math.min(Math.max(minutes, 0), length);
  return [offset, minutes < 0 || minutes >= length];
}

/** Label of the "now" line in the locale's short time format: "09:05", "9:05 AM". */
export function formatNowOffset<TDate>(
  dateUtils: DateAdapter<TDate>,
  offset: number,
  bounds: Pick<TimeBounds, "hourMin" | "hideMinMaxTime">
) {
  return formatTimeOfDay(dateUtils, (bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0) + Math.floor(offset));
}

/** Hour rows of the day/week timeline. */
export function buildTimeRows<TDate>(
  dateUtils: DateAdapter<TDate>,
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
      return [minutes, "", preventOutBoundsChanges && (minutes < hourMin * 60 || minutes >= hourMax * 60)] as [
        number,
        string,
        boolean,
      ];
    }),
  }));

  return hideMinMaxTime ? rows.slice(Math.max(Math.floor(hourMin), 0), Math.min(hourMax, 24)) : rows;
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
export function splitIntoDays(start: number, end: number, dayCount: number, bounds: TimeBounds): EventSegment[] {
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

/** The part of an event shown in one column of the timeline. */
export interface ColumnSegment extends EventSegment {
  column: number;
}

/**
 * The parts a range is drawn in, as {@link splitIntoDays} gives them, in the `columns` of the days:
 * with columns of resources, in those of `resources` on each day.
 */
export function splitIntoColumns(
  [start, end]: readonly [number, number],
  dayCount: number,
  bounds: TimeBounds,
  columns: readonly TimelineColumn<unknown>[],
  resources: readonly ResourceKey[] | undefined
): ColumnSegment[] {
  const shown = getEventColumnResources(resources, columns);
  return splitIntoDays(start, end, dayCount, bounds).flatMap((segment) =>
    columns.flatMap(({ dayIndex, resource }, column) =>
      dayIndex === segment.dayIndex && shown.includes(resource) ? [{ ...segment, column }] : []
    )
  );
}

/**
 * Lays out the events of each of `days`, overlapping events side by side. With `columns` of
 * resources, an event is in the column of each of its own, and makes room for the events of that
 * column alone. Events that
 * cross midnight appear in every day they cover (see {@link splitIntoDays}). All-day events
 * are left out: they go in the row above the timeline (see {@link arrangeAllDayRow}).
 */
export function arrangeEventsByDay<TValue, TDate>(
  eventMap: EventMap<TValue, TDate>,
  dateUtils: DateAdapter<TDate>,
  timelineHeight: number,
  days: TDate[],
  bounds: TimeBounds,
  /** The columns the days are split into (see {@link getTimelineColumns}): a day each by default. */
  columns: readonly TimelineColumn<TDate>[] = getTimelineColumns(dateUtils, days)
): EventGroup<TValue, TDate>[] {
  const parts: (Omit<MeasuredEventData<TValue, TDate>, "rect"> & { origin: number })[][] = columns.map(() => []);
  const origin = days[0];

  if (origin) {
    for (const event of eventMap.values()) {
      if (event.allDay) continue;
      const start = toDayMinutes(dateUtils, origin, event.date);
      const segments = splitIntoDays(start, start + event.duration, days.length, bounds);
      if (segments.length === 0) continue;
      const resources = getEventColumnResources(event.resources, columns);
      columns.forEach((column, idx) => {
        const segment = segments.find(({ dayIndex }) => dayIndex === column.dayIndex);
        if (!segment || !resources.includes(column.resource)) return;
        parts[idx].push({
          ...event,
          date: segment.isStart ? event.date : days[segment.dayIndex],
          start: segment.start,
          duration: segment.duration,
          isStart: segment.isStart,
          isEnd: segment.isEnd,
          // where the event really starts on this day's timeline: before it, for a later day
          origin: start - segment.dayIndex * DAY_MINUTES - (bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0),
        });
      });
    }
  }

  return columns.map(({ date }, idx) => ({
    date,
    events: arrangeRects(
      parts[idx].map(({ origin, ...event }) => ({
        bag: event,
        height: event.duration,
        width: 100,
        x: 0,
        y: event.start,
        origin,
      })),
      100,
      timelineHeight,
      // half an hour shows the title of the event below
      { nestAfter: NEST_AFTER_MINUTES }
    ).map(({ bag, ...rect }) => ({ ...bag, rect })),
  }));
}

export interface ResizeOptions {
  /** Number of visible days; the event and the pointer are in {@link toDayMinutes} from the first. */
  dayCount: number;
  bounds: TimeBounds;
  timeStep: number;
  /**
   * Editable range of a day in timeline minutes (`[0, length]` without a time frame). An event
   * across midnight starts in its first day's range and ends in its last day's; the hours between
   * are not checked (see {@link fitsFrameEdges}).
   */
  getFrame: (dayIndex: number) => [number, number];
  canEditDay: (dayIndex: number) => boolean;
  /**
   * Whether a change may take an event across midnight (`allowAcrossMidnight`). Defaults to true;
   * false keeps a resized edge in the days the event covers, one day for most, and refuses a drop
   * from elsewhere across midnight.
   */
  acrossMidnight?: boolean;
}

/**
 * New `[start, end]` of an event whose top or bottom edge is dragged to the pointer:
 * `pointerDay` and `pointerMinute` (timeline minutes in that day, snapped). Across days
 * like macOS Calendar: dragging the bottom edge into a later day ends the event there,
 * the first day filling to midnight. An edge stays in the editable range of the day it is in,
 * so with a time frame an event across midnight still starts and ends in working hours. Returns
 * `null` where the edge cannot go (a day it would cover cannot be edited), so the caller keeps
 * the last valid range. Without `acrossMidnight`, an edge stays in the days the event covers.
 */
export function resizeEventRange(
  event: { start: number; end: number },
  edge: "top" | "bottom",
  pointerDay: number,
  pointerMinute: number,
  options: ResizeOptions
): [number, number] | null {
  const { bounds, timeStep, getFrame, canEditDay, dayCount, acrossMidnight = true } = options;
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const timeline = bounds.hideMinMaxTime ? (bounds.hourMax - bounds.hourMin) * 60 : DAY_MINUTES;
  const startDay = Math.floor(event.start / DAY_MINUTES);
  const endDay = event.end > event.start ? Math.ceil(event.end / DAY_MINUTES) - 1 : startDay;
  const edgeDay = edge === "top" ? startDay : endDay;

  // The bottom edge cannot pass the start's day, nor the top edge the end's day; without
  // `acrossMidnight`, neither leaves the days the event covers.
  let day = edge === "bottom" ? Math.max(pointerDay, startDay) : Math.min(pointerDay, endDay);
  if (!acrossMidnight) day = Math.min(Math.max(day, startDay), endDay);
  // In another day than the pointer's (held back by the rules above), the edge goes as far
  // towards the pointer as it can: to the start of a later day, to the end of an earlier one.
  let minute = day === pointerDay ? pointerMinute : day > pointerDay ? 0 : timeline;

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

  return canCoverDays(range, dayCount, canEditDay) ? range : null;
}

/**
 * Calendar days a timed event from `start` to `end` reaches: 1 within a day, an end at midnight
 * being the day before's.
 */
export function getEventDayCount<TDate>(dateUtils: DateAdapter<TDate>, start: TDate, end: TDate): number {
  const startDay = dateUtils.getStartOfDay(start);
  const endMinutes = toDayMinutes(dateUtils, startDay, end);
  return Math.max(Math.ceil(endMinutes / DAY_MINUTES), 1);
}

/** Calendar days an event at a time of day reaches (see {@link getEventDayCount}). */
export function getEventDataDayCount<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "duration">
): number {
  return getEventDayCount(dateUtils, event.date, addMinutesFromStart(dateUtils, event.date, event.duration));
}

/**
 * Whether an event at `date` changed by `info` reaches no more than `days` calendar days (see
 * {@link getEventDayCount}), as `allowAcrossMidnight` false asks: a change does not take an event
 * across midnight, unless it was across midnight already. An all-day event is not limited.
 */
export function keepsToDays<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  info: EventChangeInfo,
  days: number,
  wasAllDay = false
): boolean {
  const { start, end, allDay } = resolveEventChange(dateUtils, date, info, wasAllDay);
  return allDay || getEventDayCount(dateUtils, start, end) <= days;
}

/** Whether `[start, end]`, in {@link toDayMinutes}, reaches past the midnight after its start. */
export function isMultiDayRange([start, end]: readonly [number, number]): boolean {
  return end > start && Math.floor(start / DAY_MINUTES) !== Math.ceil(end / DAY_MINUTES) - 1;
}

/**
 * Whether an event at `[start, end]` (in {@link toDayMinutes}) across midnight may be there: it
 * starts in its first day's editable range and ends in its last day's, an end at midnight being
 * the day before's; the hours between are not checked. Every visible day it covers can be
 * edited; an edge in a day out of view is not checked.
 */
export function fitsFrameEdges(
  [start, end]: readonly [number, number],
  { bounds, getFrame, canEditDay, dayCount }: Pick<ResizeOptions, "bounds" | "getFrame" | "canEditDay" | "dayCount">
): boolean {
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const inFrame = (day: number, minute: number) => {
    if (day < 0 || day >= dayCount) return true;
    const [top, bottom] = getFrame(day);
    return minute >= top && minute <= bottom;
  };
  const startDay = Math.floor(start / DAY_MINUTES);
  const endDay = end > start ? Math.ceil(end / DAY_MINUTES) - 1 : startDay;
  return (
    inFrame(startDay, start - startDay * DAY_MINUTES - offset) &&
    inFrame(endDay, end - endDay * DAY_MINUTES - offset) &&
    canCoverDays([start, end], dayCount, canEditDay)
  );
}

/** Whether every one of `dayCount` visible days that `[start, end]` covers can be edited. */
export function canCoverDays(
  [start, end]: readonly [number, number],
  dayCount: number,
  canEditDay: (dayIndex: number) => boolean
): boolean {
  const first = Math.max(Math.floor(start / DAY_MINUTES), 0);
  const last = Math.min((end > start ? Math.ceil(end / DAY_MINUTES) : first + 1) - 1, dayCount - 1);
  for (let idx = first; idx <= last; idx++) {
    if (!canEditDay(idx)) return false;
  }
  return true;
}

/**
 * Whether an event at `date` changed by `info` keeps to a time frame that limits edits, as on the
 * timeline (see {@link fitsFrameEdges}): it does not start on a past day, and an event that is not
 * all-day starts in the frame of its first day (today's from now) and ends in the frame of its
 * last day, an end at midnight being the day before's 24:00. The hours between are not checked.
 * Given the event as it was (`original`), an edge the change leaves where it was is not checked
 * either, as on the timeline: an event under way, its start before now, may be stretched by its end.
 * So may an all-day event under way, begun on a past day; its start does not move into the past.
 */
export function fitsTimeFrameDates<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  info: EventChangeInfo,
  bounds: TimeBounds,
  wasAllDay = false,
  original?: Pick<EventData<unknown, TDate>, "date" | "duration">
): boolean {
  const { start, end, allDay } = resolveEventChange(dateUtils, date, info, wasAllDay);
  // to the minute, as a change is made: the event's own dates may have seconds
  const stays = (at: TDate, was: TDate | undefined) =>
    was !== undefined && Math.abs(dateUtils.toMillis(at) - dateUtils.toMillis(was)) < 60_000;
  const wasEnd = original && dateUtils.addMinutes(original.date, original.duration);
  if (isPastDay(dateUtils, start)) {
    const isUnderWay = wasEnd !== undefined && dateUtils.isBefore(dateUtils.getToday(), wasEnd);
    return allDay && wasAllDay && isUnderWay && stays(start, original && dateUtils.getStartOfDay(original.date));
  }
  if (allDay) return true;
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const minuteOf = (at: TDate) => dateUtils.getHours(at) * 60 + dateUtils.getMinutes(at);
  const inFrame = (day: TDate, minute: number) => {
    const [top, bottom] = getTimeFrame(dateUtils, day, bounds);
    return minute - offset >= top && minute - offset <= bottom;
  };
  const endsAtMidnight = minuteOf(end) === 0 && dateUtils.isBefore(start, end);
  const endDay = endsAtMidnight ? dateUtils.addDays(dateUtils.getStartOfDay(end), -1) : end;
  return (
    (stays(start, original?.date) || inFrame(start, minuteOf(start))) &&
    (stays(end, wasEnd) || inFrame(endDay, endsAtMidnight ? DAY_MINUTES : minuteOf(end)))
  );
}

/**
 * Whether a timed event (the whole one, not a day's part of it) can be resized where a time frame
 * limits edits: it does not start on a past day, and some of it lies in the editable range of a
 * day it covers (today's from now), an edge on the range's start or end counting as in it, as
 * {@link resizeEventRange} may leave it there: an event across midnight from 19:00 to 08:00 with
 * working hours 8:00-19:00 can. An event wholly out of working hours, across midnight or not,
 * cannot; one that only starts or ends out of them can, its edges kept in them as it is resized.
 */
export function canResizeInTimeFrame<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "start" | "duration">,
  bounds: TimeBounds
): boolean {
  if (isPastDay(dateUtils, event.date)) return false;
  // in minutes from the midnight that starts the event's first day
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const start = event.start + offset;
  const end = start + event.duration;
  const firstDay = dateUtils.getStartOfDay(event.date);
  for (let idx = 0; idx === 0 || idx * DAY_MINUTES < end; idx++) {
    const [top, bottom] = getTimeFrame(dateUtils, dateUtils.addDays(firstDay, idx), bounds);
    const dayStart = idx * DAY_MINUTES + offset;
    if (end >= dayStart + top && start <= dayStart + bottom) return true;
  }
  return false;
}

/**
 * Whether every day an event at `date` changed by `info` reaches can be edited, as
 * {@link canCoverDays} does on the timeline: a drop that would cover a disabled day is refused.
 */
export function canCoverDates<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  info: EventChangeInfo,
  canEditDay: (day: TDate) => boolean
): boolean {
  const { start, end } = resolveEventChange(dateUtils, date, info);
  let day = dateUtils.getStartOfDay(start);
  do {
    if (!canEditDay(day)) return false;
    day = dateUtils.addDays(day, 1);
  } while (dateUtils.isBefore(day, end));
  return true;
}

/** A range placed on the timeline, and whether it may go there. */
export interface PlacedRange {
  /** `[start, end]` in {@link toDayMinutes} from the first visible day. */
  range: [number, number];
  valid: boolean;
}

/**
 * Where an event `length` minutes long goes when moved to the pointer, `pointerDay` and
 * `pointerMinute` (timeline minutes in that day), the point `grab` minutes after its start
 * kept under the pointer and its start on the nearest step. An event within one day
 * (`multiDay` false) stays in the pointer's day: moved inside its editable range, or, with
 * `followPointer`, left under the pointer (inside the timeline) and valid only when all of it is
 * in that range. One across midnight keeps its length and its days, valid where it starts and ends
 * in the editable ranges of its first and last days and every day it covers can be edited (see
 * {@link fitsFrameEdges}). A range that is not valid is where it would be drawn, blocked.
 */
export function placeEventRange(
  length: number,
  grab: number,
  multiDay: boolean,
  pointerDay: number,
  pointerMinute: number,
  options: ResizeOptions,
  followPointer = false
): PlacedRange {
  const { bounds, timeStep, getFrame, canEditDay } = options;
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const snap = (m: number) => Math.round(m / timeStep) * timeStep;
  const dayStart = pointerDay * DAY_MINUTES + offset;

  if (multiDay) {
    const start = snap(dayStart + pointerMinute - grab);
    const range: [number, number] = [start, start + length];
    return { range, valid: fitsFrameEdges(range, options) };
  }

  const [frameTop, frameBottom] = getFrame(pointerDay);
  if (followPointer) {
    const timeline = (bounds.hideMinMaxTime ? bounds.hourMax - bounds.hourMin : 24) * 60;
    const top = Math.min(Math.max(snap(pointerMinute - grab), 0), timeline - length);
    return {
      range: [dayStart + top, dayStart + top + length],
      valid: canEditDay(pointerDay) && top >= frameTop && top + length <= frameBottom,
    };
  }
  const top = Math.min(Math.max(snap(pointerMinute - grab), frameTop), frameBottom - length);
  return {
    range: [dayStart + top, dayStart + top + length],
    valid: canEditDay(pointerDay) && frameBottom - frameTop >= length,
  };
}

/**
 * The days the day and week views show, from the first to the last, in a row: the hidden ones
 * between them too, which get no column (see `getTimelineColumns`).
 */
export function getVisibleDays<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  viewValue: TDate,
  startWeek: WeekDay = dateUtils.getWeekDay(viewValue) as WeekDay,
  shown: ShownDays = ALL_DAYS
): TDate[] {
  if (view === "day") return [viewValue];
  const start = normalizeViewValue(dateUtils, "week", viewValue, startWeek, shown);
  const { end } = getViewRange(dateUtils, "week", start, startWeek, shown);
  const days: TDate[] = [];
  for (let day = start; dateUtils.isBefore(day, end); day = dateUtils.addDays(day, 1)) days.push(day);
  const isShown = days.map((day) => isDayShown(dateUtils, day, shown));
  return days.slice(isShown.indexOf(true), isShown.lastIndexOf(true) + 1);
}

/** The first day of the grid of a month: its first week with a day of the month to show. */
function getMonthGridStart<TDate>(
  dateUtils: DateAdapter<TDate>,
  month: TDate,
  startWeek: WeekDay,
  shown: ShownDays
): TDate {
  // the month may begin on hidden days alone, a weekend
  const first = addShownDays(dateUtils, dateUtils.getStartOfMonth(month), 0, shown);
  return dateUtils.getStartOfWeek(first, startWeek);
}

/** The days of a month in 6 weeks from `startWeek`, but for the hidden ones: 7 or fewer in a week. */
export function getMonthGrid<TDate>(
  dateUtils: DateAdapter<TDate>,
  month: TDate,
  startWeek: WeekDay,
  shown: ShownDays = ALL_DAYS
): TDate[] {
  const gridStart = getMonthGridStart(dateUtils, month, startWeek, shown);
  return Array.from({ length: MONTH_GRID_DAYS }, (_, idx) => dateUtils.addDays(gridStart, idx)).filter((day) =>
    isDayShown(dateUtils, day, shown)
  );
}

/** The cells of a month's grid (see {@link getMonthGrid}) a week each: 7 of them, or fewer with days hidden. */
export function splitIntoWeeks<T>(cells: readonly T[]): T[][] {
  const length = cells.length / MONTH_GRID_WEEKS;
  return Array.from({ length: MONTH_GRID_WEEKS }, (_, week) => cells.slice(week * length, (week + 1) * length));
}

/** Short weekday names in display order, those shown. */
export function getWeekdayNames<TDate>(
  dateUtils: DateAdapter<TDate>,
  startWeek: WeekDay,
  { hidden }: ShownDays = ALL_DAYS
): string[] {
  return Array.from({ length: 7 }, (_, idx) => ((startWeek + idx) % 7) as WeekDay)
    .filter((day) => !hidden.includes(day))
    .map((day) => dateUtils.weekDayShortName(day));
}

/** Events grouped by {@link getDayKey}, sorted by start time. */
/** An event in one day of the month grid; one that crosses midnight is in every day it covers. */
export interface DayEventData<TValue = unknown, TDate = Date> extends EventData<TValue, TDate> {
  /** Whether the event starts / ends in this day. */
  isStart: boolean;
  isEnd: boolean;
}

/**
 * Groups events by the days they cover, keyed by {@link getDayKey}. An event that crosses
 * midnight is listed in each of its days (an end at midnight does not reach the next day).
 * Each day lists all-day events first, then events that span several days, then the rest
 * by start.
 */
export function groupEventsByDay<TValue, TDate>(
  eventMap: EventMap<TValue, TDate>,
  dateUtils: DateAdapter<TDate>
): Map<string, DayEventData<TValue, TDate>[]> {
  const map = new Map<string, DayEventData<TValue, TDate>[]>();
  for (const eventData of eventMap.values()) {
    const lastDay = getEventDataDayCount(dateUtils, eventData) - 1;
    const firstDate = dateUtils.getStartOfDay(eventData.date);
    for (let day = 0; day <= lastDay; day++) {
      const key = getDayKey(dateUtils, day === 0 ? firstDate : dateUtils.addDays(firstDate, day));
      const events = map.get(key) ?? [];
      events.push({ ...eventData, isStart: day === 0, isEnd: day === lastDay });
      map.set(key, events);
    }
  }
  const spansDays = (event: DayEventData<TValue, TDate>) => !(event.isStart && event.isEnd);
  for (const events of map.values()) {
    events.sort(
      (left, right) =>
        Number(right.allDay) - Number(left.allDay) ||
        Number(spansDays(right)) - Number(spansDays(left)) ||
        dateUtils.toMillis(left.date) - dateUtils.toMillis(right.date) ||
        right.duration - left.duration
    );
  }
  return map;
}

/**
 * An event in one week row of the month grid, or in the all-day row above a timeline: one bar
 * across the days it covers there.
 */
export interface MonthBar<TValue = unknown, TDate = Date> extends DayEventData<TValue, TDate> {
  /** First column of the bar: a day of the week, 0–6, or a column of the timeline. `isStart` / `isEnd` say whether the event starts / ends in this week. */
  column: number;
  /** Number of days, or columns, the bar covers. */
  span: number;
  /** Row of the bar under the day numbers, from 0. */
  lane: number;
}

export interface MonthWeekLayout<TValue = unknown, TDate = Date> {
  /** Bars in lanes below `maxLanes`, the ones to draw. */
  bars: MonthBar<TValue, TDate>[];
  /** For each day of the week, the number of events that did not fit into `maxLanes`. */
  hidden: number[];
}

/**
 * Geometry of a month week row, as the stylesheets lay it out: the day numbers, then one
 * row per lane, then the row of "+N more" labels, with a gap between rows.
 */
export const MONTH_WEEK_GEOMETRY = { header: 38, lane: 20, more: 18, gap: 2 } as const;

/**
 * Number of event lanes that fit into a month week row `height` pixels tall, at most
 * `maxLanes`: events past it collapse into "+N more" instead of being cut off.
 */
export function getMonthLaneCount(height: number, maxLanes: number): number {
  const { header, lane, more, gap } = MONTH_WEEK_GEOMETRY;
  // the rows before the lanes and after them, each followed by a gap
  const fixed = header + gap + more + gap;
  const fits = Math.floor((height - fixed) / (lane + gap));
  return Math.max(0, Math.min(maxLanes, fits));
}

/**
 * Lays out one week row of the month grid (`weekDays`, those shown): every event that touches the week becomes one
 * bar across its days there, in the lowest lane free on all of them. All-day events come
 * first, then events that span several days, then the rest by start. An end at midnight
 * does not reach the next day. A bar with no lane free on all its days is drawn in parts on
 * the days with room, and counted in "+N more" on the others only. The event keyed `first`
 * (a drag drawn where it would land) goes before all, so it is never among the events
 * collapsed into "+N more". The event keyed `source` (the one dragged, where it was) comes
 * next, never in parts; with no lane left it is not counted in "+N more" either: it is drawn
 * where it would land. The event `kept` (the one being changed, or last changed) goes before all
 * where it would be collapsed, and stays in its lane when it has one (see {@link KeptEvent}).
 */
export function arrangeMonthWeek<TValue, TDate>(
  eventMap: EventMap<TValue, TDate>,
  dateUtils: DateAdapter<TDate>,
  weekDays: TDate[],
  maxLanes: number,
  first?: EventKey,
  source?: EventKey,
  kept?: KeptEvent
): MonthWeekLayout<TValue, TDate> {
  return arrangeBars(eventMap.values(), dateUtils, weekDays, maxLanes, first, source, kept);
}

/**
 * Lays out the row of all-day events above the timeline of `days` (one day or a week) like a
 * week of the month grid: each all-day event is one bar across its days there. Other events
 * are left out: they are on the timeline. The event `kept` is not collapsed, as there. With
 * `columns` of resources, an event has a bar in those of each of its own, one for every run of
 * columns side by side.
 */
export function arrangeAllDayRow<TValue, TDate>(
  eventMap: EventMap<TValue, TDate>,
  dateUtils: DateAdapter<TDate>,
  days: TDate[],
  maxLanes: number,
  kept?: KeptEvent,
  /** The columns the days are split into (see {@link getTimelineColumns}): a day each by default. */
  columns?: readonly TimelineColumn<TDate>[]
): MonthWeekLayout<TValue, TDate> {
  const allDay = [...eventMap.values()].filter((event) => event.allDay);
  return arrangeBars(allDay, dateUtils, days, maxLanes, undefined, undefined, kept, columns);
}

/** An event being changed, or last changed: it is not collapsed into "+N more". */
export interface KeptEvent {
  key: EventKey;
  /** The lane it stays in, the others making way: a bar being stretched does not jump. */
  lane?: number;
  /** Changed already: with nothing above it in its lane it goes up, as the others do. */
  isSettled?: boolean;
}

/** The lanes of the bars of an event when its resize began: in each week, and of the bar grabbed. */
export interface PinnedLanes {
  key: EventKey;
  lane: number;
  weeks: readonly (number | undefined)[];
}

/**
 * The event to keep in a week (of the month, or the row of all-day events as week 0): the one being
 * stretched, else the one last changed, in the lanes it was in when it was grabbed.
 */
export function getKeptEvent(
  week: number,
  resizingKey: EventKey | undefined,
  changedKey: EventKey | undefined,
  pinned: PinnedLanes | null
): KeptEvent | undefined {
  const key = resizingKey ?? changedKey;
  if (key === undefined) return undefined;
  if (pinned?.key !== key) return { key };
  return { key, lane: pinned.weeks[week] ?? pinned.lane, isSettled: resizingKey === undefined };
}

/** A column for each day of a week of the month, some of whose days may be hidden. */
function getWeekColumns<TDate>(dateUtils: DateAdapter<TDate>, weekDays: readonly TDate[]): TimelineColumn<TDate>[] {
  return weekDays.map((date, idx) => ({
    key: String(idx),
    date,
    dayIndex: Math.floor(toDayMinutes(dateUtils, weekDays[0], date) / DAY_MINUTES),
    resource: undefined,
  }));
}

/** Bars of `events` across `weekDays`, in lanes: see {@link arrangeMonthWeek}. */
function arrangeBars<TValue, TDate>(
  events: Iterable<EventData<TValue, TDate>>,
  dateUtils: DateAdapter<TDate>,
  weekDays: TDate[],
  maxLanes: number,
  first?: EventKey,
  source?: EventKey,
  kept?: KeptEvent,
  columns: readonly TimelineColumn<TDate>[] = getWeekColumns(dateUtils, weekDays)
): MonthWeekLayout<TValue, TDate> {
  const origin = weekDays[0];
  if (!origin) return { bars: [], hidden: columns.map(() => 0) };

  const items: { bar: Omit<MonthBar<TValue, TDate>, "lane">; days: number }[] = [];
  for (const event of events) {
    const firstDay = Math.floor(toDayMinutes(dateUtils, origin, event.date) / DAY_MINUTES);
    // counted by the calendar: a day of 25 hours, as the clocks go back, is a day
    const lastDay = firstDay + getEventDataDayCount(dateUtils, event) - 1;
    for (const resource of getEventColumnResources(event.resources, columns)) {
      for (const { column, span } of getColumnRuns(columns, resource, firstDay, lastDay)) {
        items.push({
          bar: {
            ...event,
            column,
            span,
            isStart: columns[column].dayIndex === firstDay,
            isEnd: columns[column + span - 1].dayIndex === lastDay,
          },
          days: lastDay - firstDay + 1,
        });
      }
    }
  }

  const place = (first?: EventKey) => placeBars(items, dateUtils, columns.length, maxLanes, first, source);
  if (kept?.lane !== undefined && kept.lane < maxLanes) {
    const pinned = placeBars(items, dateUtils, columns.length, maxLanes, kept.key, source, kept.lane);
    if (!kept.isSettled || !pinned.hasRoomAbove) return pinned;
  }
  const layout = place(first);
  return kept && layout.collapsed.has(kept.key) ? place(kept.key) : layout;
}

/** Lanes for the bars of {@link arrangeBars}. */
function placeBars<TValue, TDate>(
  items: { bar: Omit<MonthBar<TValue, TDate>, "lane">; days: number }[],
  dateUtils: DateAdapter<TDate>,
  columnCount: number,
  maxLanes: number,
  first?: EventKey,
  source?: EventKey,
  /** The lane of `first`; the first one by default. */
  firstLane = 0
): MonthWeekLayout<TValue, TDate> & { collapsed: Set<EventKey>; hasRoomAbove: boolean } {
  const hidden = Array.from({ length: columnCount }, () => 0);
  // the events in "+N more" on some day
  const collapsed = new Set<EventKey>();

  // `first`, then `source`, then the rest
  const rank = (key: EventKey) =>
    first !== undefined && key === first ? 2 : source !== undefined && key === source ? 1 : 0;
  const sorted = [...items].sort(
    (left, right) =>
      rank(right.bar.key) - rank(left.bar.key) ||
      left.bar.column - right.bar.column ||
      Number(right.bar.allDay) - Number(left.bar.allDay) ||
      Number(right.days > 1) - Number(left.days > 1) ||
      right.days - left.days ||
      dateUtils.toMillis(left.bar.date) - dateUtils.toMillis(right.bar.date) ||
      right.bar.duration - left.bar.duration
  );

  const isFree = (taken: boolean[], days: number[]) => days.every((day) => !taken[day]);
  // lanes[lane][day]: whether the lane is taken on that day
  const lanes: boolean[][] = [];
  const bars: MonthBar<TValue, TDate>[] = [];
  for (const { bar } of sorted) {
    const days = Array.from({ length: bar.span }, (_, idx) => bar.column + idx);
    let lane = first !== undefined && bar.key === first ? firstLane : lanes.findIndex((taken) => isFree(taken, days));
    if (lane < 0) lane = lanes.length;
    while (lanes.length <= lane) lanes.push(Array.from({ length: columnCount }, () => false));
    if (lane < maxLanes) {
      for (const day of days) lanes[lane][day] = true;
      bars.push({ ...bar, lane });
    } else if (source !== undefined && bar.key === source) {
      // the moved event where it was: drawn there whole, or not at all
      for (const day of days) lanes[lane][day] = true;
    } else {
      // no lane free on all its days: drawn on the days with room, in parts, "+N more" on the rest
      const last = bar.column + bar.span - 1;
      for (let day = bar.column; day <= last;) {
        const free = lanes.findIndex((taken, idx) => idx < maxLanes && !taken[day]);
        if (free < 0) {
          hidden[day]++;
          collapsed.add(bar.key);
          day++;
          continue;
        }
        const start = day;
        while (day <= last && !lanes[free][day]) lanes[free][day++] = true;
        bars.push({
          ...bar,
          column: start,
          span: day - start,
          lane: free,
          isStart: bar.isStart && start === bar.column,
          isEnd: bar.isEnd && day - 1 === last,
        });
      }
    }
  }
  const ownDays = bars
    .filter((bar) => bar.key === first)
    .flatMap((bar) => Array.from({ length: bar.span }, (_, idx) => bar.column + idx));
  const hasRoomAbove = lanes.slice(0, firstLane).some((taken) => isFree(taken, ownDays));
  return { bars, hidden, collapsed, hasRoomAbove };
}

/**
 * Moves the first or the last day of an event to `target`, keeping its times of day (like
 * dragging a month-view bar by its left or right edge). The edge does not pass the other
 * one: when both end up in one day in the wrong order, the event keeps an hour there.
 * Returns the new start day and range, or `null` when nothing changes.
 */
export function resizeEventDays<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: Pick<EventData<unknown, TDate>, "date" | "duration">,
  edge: "start" | "end",
  target: TDate
): { date: TDate; info: EventChangeInfo } | null {
  const origin = dateUtils.getStartOfDay(event.date);
  // both by the clock, as the bar is drawn: a day is 1440 minutes, one of 25 hours too
  const start = toDayMinutes(dateUtils, origin, event.date);
  const end = toDayMinutes(dateUtils, origin, addMinutesFromStart(dateUtils, event.date, event.duration));
  const lastDay = getEventDataDayCount(dateUtils, event) - 1;
  const targetDay = Math.round(toDayMinutes(dateUtils, origin, dateUtils.getStartOfDay(target)) / DAY_MINUTES);
  const isSameDay = edge === "start" ? Math.min(targetDay, lastDay) === 0 : Math.max(targetDay, 0) === lastDay;
  if (isSameDay) return null;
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

  const dayIndex = Math.floor(nextStart / DAY_MINUTES);
  // a duration is elapsed time
  const [from, to] = [nextStart, nextEnd].map((minutes) => fromDayMinutes(dateUtils, origin, minutes));
  return {
    date: fromDayMinutes(dateUtils, origin, dayIndex * DAY_MINUTES),
    info: { from: nextStart - dayIndex * DAY_MINUTES, duration: dateUtils.getDifferenceInMinutes(to, from) },
  };
}

/**
 * Toolbar heading in the adapter's locale. Headings are whole phrases whose word order
 * and grammatical case differ between languages, so they come from `Intl` rather than
 * from concatenated adapter patterns:
 * - day: "13 May 2024", "13 мая 2024 г."
 * - week: "13–19 May 2024", "29 Apr – 5 May 2024", "30 Dec 2024 – 5 Jan 2025"
 * - month: "May 2024", "май 2024 г."
 * - year: "2024"
 * - agenda: as the month's or the week's, whichever it lists
 */
export function getViewHeading<TDate>(
  dateUtils: DateAdapter<TDate>,
  view: CalendarView,
  viewValue: TDate,
  startWeek: WeekDay,
  shown: ShownDays = ALL_DAYS
): string {
  const { toMillis } = dateUtils;
  const period = getViewPeriod(view, shown);

  if (period.view === "day") {
    return intlFormat(dateUtils, { day: "numeric", month: "long", year: "numeric" }).format(toMillis(viewValue));
  }

  if (period.view === "week") {
    const days = getVisibleDays(dateUtils, "week", viewValue, startWeek, period.shown);
    return intlFormat(dateUtils, { day: "numeric", month: "short", year: "numeric" }).formatRange(
      toMillis(days[0]),
      toMillis(days[days.length - 1])
    );
  }

  if (period.view === "year") {
    return intlFormat(dateUtils, { year: "numeric" }).format(toMillis(viewValue));
  }

  return formatMonthYear(dateUtils, viewValue);
}

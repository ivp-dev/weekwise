/**
 * The agenda view, shared by the UI packages: the events of a month or a week as a list, day by day,
 * with no grid of hours.
 */
import type { DateAdapter, WeekDay } from "./DateAdapter";
import { getEventDataDayCount, getViewRange, groupEventsByDay } from "./calendar";
import type { AgendaViewOptions, DayEventData, EventMap } from "./calendar";
import { getDayKey, toDayMinutes } from "./dates";
import { addMinutesFromStart, DAY_MINUTES } from "./internal";
import type { CalendarMessages } from "./messages";
import { isDayShown, type ShownDays } from "./shownDays";
import shallowEqual from "./utils/shallowEqual";

/** An event listed in one of its days: one of several days is listed in each. */
export interface AgendaEvent<TValue = unknown, TDate = Date> extends DayEventData<TValue, TDate> {
  /** Which of its days it is listed in, from 1. */
  dayNumber: number;
  /** The days it covers. */
  dayCount: number;
}

export interface AgendaDay<TValue = unknown, TDate = Date> {
  date: TDate;
  /** The day's index in the period, the days left out of the list counted too. */
  index: number;
  isToday: boolean;
  isPast: boolean;
  /** The list opens at this day: today, else the first one listed after it. */
  isStart: boolean;
  events: AgendaEvent<TValue, TDate>[];
}

/**
 * The days the agenda lists: those of its period with events and today or, with `emptyDays`, all of
 * them, but for the hidden ones. All-day events come first in a day, then those that go on from the
 * day before, then the rest by start.
 */
export function getAgendaDays<TValue, TDate>(
  dateUtils: DateAdapter<TDate>,
  eventMap: EventMap<TValue, TDate>,
  viewValue: TDate,
  startWeek: WeekDay,
  shown: ShownDays,
  { emptyDays = false }: Pick<AgendaViewOptions, "emptyDays"> = {}
): AgendaDay<TValue, TDate>[] {
  const { start, end } = getViewRange(dateUtils, "agenda", viewValue, startWeek, shown);
  const today = dateUtils.getToday();
  const isTodayInPeriod = !dateUtils.isBefore(today, start) && dateUtils.isBefore(today, end);
  const eventsByDay = groupEventsByDay(eventMap, dateUtils);

  const days: AgendaDay<TValue, TDate>[] = [];
  let hasStart = !isTodayInPeriod;
  for (let index = 0, date = start; dateUtils.isBefore(date, end); index++, date = dateUtils.addDays(date, 1)) {
    const events = eventsByDay.get(getDayKey(dateUtils, date)) ?? [];
    const isToday = dateUtils.isToday(date);
    if (!isDayShown(dateUtils, date, shown) || (events.length === 0 && !isToday && !emptyDays)) continue;
    const isPast = dateUtils.isBefore(date, today);
    const isStart = !hasStart && !isPast;
    if (isStart) hasStart = true;
    days.push({
      date,
      index,
      isToday,
      isPast,
      isStart,
      events: events.map((event) => toAgendaEvent(dateUtils, event, date)).sort(byTime(dateUtils)),
    });
  }
  return days;
}

function toAgendaEvent<TValue, TDate>(
  dateUtils: DateAdapter<TDate>,
  event: DayEventData<TValue, TDate>,
  day: TDate
): AgendaEvent<TValue, TDate> {
  const firstDay = dateUtils.getStartOfDay(event.date);
  return {
    ...event,
    dayNumber: Math.round(toDayMinutes(dateUtils, firstDay, day) / DAY_MINUTES) + 1,
    dayCount: getEventDataDayCount(dateUtils, event),
  };
}

const byTime =
  <TDate>(dateUtils: DateAdapter<TDate>) =>
  (left: AgendaEvent<unknown, TDate>, right: AgendaEvent<unknown, TDate>) =>
    Number(right.allDay) - Number(left.allDay) ||
    dateUtils.toMillis(left.date) - dateUtils.toMillis(right.date) ||
    right.duration - left.duration;

/**
 * The time of an event in one of its days: "09:00 – 10:30"; "from 22:00" and "until 06:00" where it
 * goes on into the next day or from the day before; "All day" where it covers the whole day.
 */
export function formatAgendaTime<TDate>(
  dateUtils: DateAdapter<TDate>,
  event: AgendaEvent<unknown, TDate>,
  messages: Pick<CalendarMessages, "allDay" | "fromTime" | "untilTime">
): string {
  const { isStart, isEnd, date, duration, dayCount } = event;
  const endDate = addMinutesFromStart(dateUtils, date, duration);
  const firstDay = dateUtils.getStartOfDay(date);
  const startsEarlier = !isStart || toDayMinutes(dateUtils, firstDay, date) === 0;
  const endsLater = !isEnd || toDayMinutes(dateUtils, firstDay, endDate) === dayCount * DAY_MINUTES;
  if (event.allDay || (startsEarlier && endsLater && duration > 0)) return messages.allDay;

  const start = dateUtils.format(date, "timeShort");
  if (duration === 0) return start;
  const end = dateUtils.format(endDate, "timeShort");
  if (isStart && isEnd) return `${start} – ${end}`;
  return isStart ? messages.fromTime(start) : messages.untilTime(end);
}

/** What the agenda adds beside an event: which of its days it is, and that it recurs. */
export function getAgendaNotes<TDate>(
  { dayNumber, dayCount, occurrence }: AgendaEvent<unknown, TDate>,
  messages: Pick<CalendarMessages, "dayOf" | "repeats">
): string[] {
  return [...(dayCount > 1 ? [messages.dayOf(dayNumber, dayCount)] : []), ...(occurrence ? [messages.repeats] : [])];
}

/** Where the line of the current time is among the events of a day. */
export interface AgendaNow {
  /** The event it is drawn in. */
  index: number;
  /** How far down that event it is, from 0 (its top) to 1 (its bottom). */
  progress: number;
}

/**
 * Where the line of the current time goes among the events of today: it passes down an event as the
 * event goes on, and between two of them it waits on their border. Those above it have begun, those
 * below have not. Null without events.
 */
export function getAgendaNow<TDate>(
  dateUtils: DateAdapter<TDate>,
  events: readonly Pick<AgendaEvent<unknown, TDate>, "allDay" | "date" | "duration">[]
): AgendaNow | null {
  if (events.length === 0) return null;
  const now = dateUtils.getNow();
  const next = events.findIndex((event) => !event.allDay && dateUtils.isAfter(event.date, now));
  const index = (next < 0 ? events.length : next) - 1;
  const begun = events[index];
  // before every event
  if (!begun) return { index: 0, progress: 0 };

  if (!begun.allDay) {
    // an event across midnight goes on in today's part of it only
    const today = dateUtils.getStartOfDay(now);
    const minuteOfDay = (date: TDate) => Math.min(Math.max(toDayMinutes(dateUtils, today, date), 0), DAY_MINUTES);
    const start = minuteOfDay(begun.date);
    const end = minuteOfDay(addMinutesFromStart(dateUtils, begun.date, begun.duration));
    const minute = minuteOfDay(now);
    if (minute < end) return { index, progress: (minute - start) / (end - start) };
  }
  return next < 0 ? { index, progress: 1 } : { index: next, progress: 0 };
}

/** Marks the day the agenda opens at (see {@link AgendaDay.isStart}). */
export const AGENDA_START_ATTRIBUTE = "data-ww-agenda-start";

/**
 * Opens the agenda at today, or at its top in a period without it. Until the user scrolls it, it
 * stays there also as days are added above, e.g. with `items` that come later.
 */
export class AgendaScroller {
  private _shown: readonly unknown[] | null = null;
  private _top = 0;

  /** `shown`: what the list is of; with another value, or another object in it, it opens anew. */
  update(root: HTMLElement, shown: readonly unknown[]): void {
    const isOpened = this._shown !== null && shallowEqual(this._shown, shown);
    if (isOpened && root.scrollTop !== this._top) return;
    const day = root.querySelector(`[${AGENDA_START_ATTRIBUTE}]`);
    const offset = day ? day.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientTop : 0;
    root.scrollTop = day ? root.scrollTop + offset : 0;
    this._shown = shown;
    // as the browser has it: no further than the end
    this._top = root.scrollTop;
  }

  /** The agenda is no longer shown. */
  reset(): void {
    this._shown = null;
  }
}

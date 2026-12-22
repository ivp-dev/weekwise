/**
 * Which days the views show: the days of the week left out of them (`hiddenDays`), the number of
 * days the week view shows in a row (`days`), and the period of the agenda (`period`). The dates are always counted by the calendar, hidden
 * days included, so an event across them keeps its length; they only get no column.
 */
import type { DateAdapter, WeekDay } from "./DateAdapter";
import type { AgendaPeriod, CalendarView } from "./calendar";

/** The days a calendar shows, one object for the same days (see {@link getShownDays}). */
export interface ShownDays {
  /** Days in a row the week view shows, from any day; undefined for a week from its first day. */
  readonly count?: number;
  /** What the agenda lists at a time; undefined for a month. */
  readonly agendaPeriod?: "week";
  /** Days of the week left out, in their order. */
  readonly hidden: readonly WeekDay[];
}

/** Every day of the week, a week at a time. */
export const ALL_DAYS: ShownDays = Object.freeze({ hidden: Object.freeze([]) });

const shownDays = new Map<string, ShownDays>([["::", ALL_DAYS]]);

/**
 * The days shown with `hiddenDays`, the week view's `days` and the agenda's `period`: the same frozen
 * object for the same days, to be compared by identity, e.g. in hook deps. Hiding the whole week
 * hides nothing.
 */
export function getShownDays(
  hiddenDays?: readonly WeekDay[],
  days?: number,
  agendaPeriod: AgendaPeriod = "month"
): ShownDays {
  const week: WeekDay[] = [0, 1, 2, 3, 4, 5, 6];
  const all = week.filter((day) => hiddenDays?.includes(day));
  const hidden = all.length < 7 ? all : [];
  const count = days === undefined || Number.isNaN(days) ? undefined : Math.max(1, Math.floor(days));
  const key = `${count ?? ""}:${hidden.join()}:${agendaPeriod === "week" ? agendaPeriod : ""}`;
  let shown = shownDays.get(key);
  if (!shown) {
    shown = Object.freeze({
      hidden: Object.freeze(hidden),
      ...(count !== undefined && { count }),
      ...(agendaPeriod === "week" && { agendaPeriod }),
    });
    shownDays.set(key, shown);
  }
  return shown;
}

/**
 * The view whose period `view` has, and its days: the agenda lists a month or a whole week, whatever
 * number of days the week view shows; any other view has its own.
 */
export function getViewPeriod(
  view: CalendarView,
  shown: ShownDays
): { view: Exclude<CalendarView, "agenda">; shown: ShownDays } {
  if (view !== "agenda") return { view, shown };
  return { view: shown.agendaPeriod ?? "month", shown: getShownDays(shown.hidden) };
}

export function isDayShown<TDate>(dateUtils: DateAdapter<TDate>, date: TDate, { hidden }: ShownDays): boolean {
  return !hidden.includes(dateUtils.getWeekDay(date) as WeekDay);
}

/** `date` moved by `count` of the days shown; `0` moves a hidden day on to the next one shown. */
export function addShownDays<TDate>(
  dateUtils: DateAdapter<TDate>,
  date: TDate,
  count: number,
  shown: ShownDays
): TDate {
  const step = count < 0 ? -1 : 1;
  let day = date;
  let left = Math.abs(count);
  while (left > 0 || !isDayShown(dateUtils, day, shown)) {
    day = dateUtils.addDays(day, step);
    if (left > 0 && isDayShown(dateUtils, day, shown)) left--;
  }
  return day;
}

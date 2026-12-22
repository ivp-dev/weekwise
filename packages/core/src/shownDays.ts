/**
 * Which days the views show: the days of the week left out of them (`hiddenDays`), and the number of
 * days the week view shows in a row (`days`). The dates are always counted by the calendar, hidden
 * days included, so an event across them keeps its length; they only get no column.
 */
import type { DateAdapter, WeekDay } from "./DateAdapter";

/** The days a calendar shows, one object for the same days (see {@link getShownDays}). */
export interface ShownDays {
  /** Days in a row the week view shows, from any day; undefined for a week from its first day. */
  readonly count?: number;
  /** Days of the week left out, in their order. */
  readonly hidden: readonly WeekDay[];
}

/** Every day of the week, a week at a time. */
export const ALL_DAYS: ShownDays = Object.freeze({ hidden: Object.freeze([]) });

const shownDays = new Map<string, ShownDays>([[":", ALL_DAYS]]);

/**
 * The days shown with `hiddenDays` and the week view's `days`: the same frozen object for the same
 * days, to be compared by identity, e.g. in hook deps. Hiding the whole week hides nothing.
 */
export function getShownDays(hiddenDays?: readonly WeekDay[], days?: number): ShownDays {
  const week: WeekDay[] = [0, 1, 2, 3, 4, 5, 6];
  const all = week.filter((day) => hiddenDays?.includes(day));
  const hidden = all.length < 7 ? all : [];
  const count = days === undefined || Number.isNaN(days) ? undefined : Math.max(1, Math.floor(days));
  const key = `${count ?? ""}:${hidden.join()}`;
  let shown = shownDays.get(key);
  if (!shown) {
    shown = Object.freeze({ hidden: Object.freeze(hidden), ...(count !== undefined && { count }) });
    shownDays.set(key, shown);
  }
  return shown;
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

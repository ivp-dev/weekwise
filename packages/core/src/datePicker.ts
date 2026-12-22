/**
 * The date picker of the toolbar heading, without a DOM: its levels, pages, cells, picks and
 * keyboard moves. The DOM and React packages render the {@link DatePickerModel} it gives and pass
 * user actions back; every rule of the picker lives here, so both behave alike.
 *
 * The picker opens at the level of the calendar's view: days for the day and week views, months
 * for the month view, years for the year view; for the agenda, those of the period it lists. Its title zooms out (days → months → years); a pick
 * above the view's own level zooms back in, a pick at it commits the date.
 */
import type { DateAdapter, WeekDay } from "./DateAdapter";
import { type CalendarView, getMonthGrid, isInViewPeriod, normalizeViewValue } from "./calendar";
import { formatMonthYear } from "./dates";
import { intlFormat } from "./internal";
import { ALL_DAYS, getViewPeriod, type ShownDays } from "./shownDays";
import type { CalendarMessages } from "./messages";

/** What one page of the picker shows: the days of a month, the months of a year or a run of years. */
export type DatePickerLevel = "days" | "months" | "years";

/** Years on one page of the years level: 3 × 4, the shape of the months level. */
export const DATE_PICKER_YEARS = 12;

/** Cells in a row of each level. */
export const DATE_PICKER_COLUMNS: Readonly<Record<DatePickerLevel, number>> = Object.freeze({
  days: 7,
  months: 3,
  years: 3,
});

const LEVEL_OF_VIEW: Readonly<Record<Exclude<CalendarView, "agenda">, DatePickerLevel>> = {
  day: "days",
  week: "days",
  month: "months",
  year: "years",
};

const PARENT_LEVEL: Readonly<Record<DatePickerLevel, DatePickerLevel | null>> = {
  days: "months",
  months: "years",
  years: null,
};

const CHILD_LEVEL: Readonly<Record<DatePickerLevel, DatePickerLevel | null>> = {
  days: null,
  months: "days",
  years: "months",
};

/** The calendar the picker belongs to. */
export interface DatePickerContext<TDate> {
  dateUtils: DateAdapter<TDate>;
  view: CalendarView;
  viewValue: TDate;
  /** The day the user last picked, if the calendar keeps one. */
  selectedDate?: TDate;
  startWeek: WeekDay;
  /** The days the calendar shows. The picker has them all; it marks those of the period. */
  shown?: ShownDays;
}

/** Where the picker is: the level, its page and the cell with the keyboard focus. */
export interface DatePickerState<TDate> {
  level: DatePickerLevel;
  /** First day of the page: of its month, its year or its first year. */
  page: TDate;
  /** A day in the cell that takes the focus (one tab stop in the grid); always on `page`. */
  focused: TDate;
}

export interface DatePickerCell<TDate> {
  /** Stable key of the cell. */
  key: string;
  date: TDate;
  /** Visible text: the day of the month, the month's short name, the year. */
  label: string;
  /** Accessible name: the whole date, month or year. */
  ariaLabel: string;
  isToday: boolean;
  /** In the period the calendar shows (a day, a week row, a month, a year). */
  isSelected: boolean;
  /** A day of the next or previous month. */
  isOutside: boolean;
  isFocused: boolean;
  /** Ends of the selected band in a row: a week row's first and last days, or a lone cell. */
  isRangeStart: boolean;
  isRangeEnd: boolean;
}

export interface DatePickerModel<TDate> {
  level: DatePickerLevel;
  /** The page shown: "December 2026", "2026", "2016 – 2027". */
  title: string;
  /** The title zooms out to the next level; false at the years. */
  canZoomOut: boolean;
  /** Level the title zooms out to, for its accessible name. */
  parentLevel: DatePickerLevel | null;
  /** Hovering a day marks its whole week (week view of a whole week). */
  isWeekPick: boolean;
  /** Short weekday names over the days; empty at the other levels. */
  weekdays: string[];
  /** The cells in rows: 6 rows of 7 days, or 4 rows of 3 months or years. */
  rows: DatePickerCell<TDate>[][];
}

/** The outcome of a pick: the date for the calendar, or the picker zoomed in to the picked unit. */
export type DatePickerPick<TDate> = { type: "commit"; date: TDate } | { type: "zoom"; state: DatePickerState<TDate> };

/** The level the picker opens at in `view`, and where a pick commits. */
export function getDatePickerLevel(view: CalendarView, shown: ShownDays = ALL_DAYS): DatePickerLevel {
  return LEVEL_OF_VIEW[getViewPeriod(view, shown).view];
}

/** Whether the calendar shows a whole week, not some days in a row in its place. */
function isWholeWeek<TDate>({ view, shown = ALL_DAYS }: DatePickerContext<TDate>): boolean {
  const period = getViewPeriod(view, shown);
  return period.view === "week" && period.shown.count === undefined;
}

/** First day of the page of `level` that holds `date`. */
export function getDatePickerPage<TDate>(dateUtils: DateAdapter<TDate>, level: DatePickerLevel, date: TDate): TDate {
  if (level === "days") return dateUtils.getStartOfMonth(date);
  if (level === "months") return dateUtils.getStartOfYearPeriod(date);
  return dateUtils.getStartOfYearPeriod(date, DATE_PICKER_YEARS);
}

/**
 * The date the picker is about: the selected day when the calendar shows it, today when the
 * calendar shows today, else the middle of a week (so that a week across two months stands for
 * the one it is mostly in) or the period's first day.
 */
export function getDatePickerAnchor<TDate>(ctx: DatePickerContext<TDate>): TDate {
  const { dateUtils, view, selectedDate } = ctx;
  if (selectedDate !== undefined && isInPeriod(ctx, selectedDate)) return selectedDate;
  const today = dateUtils.getToday();
  if (isInPeriod(ctx, today)) return today;
  const start = normalizeViewValue(dateUtils, view, ctx.viewValue, ctx.startWeek, ctx.shown);
  return isWholeWeek(ctx) ? dateUtils.addDays(dateUtils.getStartOfDay(start), 3) : start;
}

/** Whether `date` is in the period the calendar shows; a view value need not be its period's first day. */
function isInPeriod<TDate>(ctx: DatePickerContext<TDate>, date: TDate): boolean {
  const { dateUtils, view, viewValue, startWeek, shown } = ctx;
  const start = normalizeViewValue(dateUtils, view, viewValue, startWeek, shown);
  return isInViewPeriod(dateUtils, view, start, date, shown);
}

function stateAt<TDate>(dateUtils: DateAdapter<TDate>, level: DatePickerLevel, focused: TDate): DatePickerState<TDate> {
  // the day itself at every level: zoomed out and back in, the focus is on the same day
  return { level, page: getDatePickerPage(dateUtils, level, focused), focused: dateUtils.getStartOfDay(focused) };
}

/** The first day of the cell of `level` that holds `date`. */
function unitStart<TDate>(dateUtils: DateAdapter<TDate>, level: DatePickerLevel, date: TDate): TDate {
  if (level === "days") return dateUtils.getStartOfDay(date);
  if (level === "months") return dateUtils.getStartOfMonth(date);
  return dateUtils.getStartOfYearPeriod(date);
}

/** The picker as it opens: at the view's level, on the page of the anchor, focused on it. */
export function openDatePicker<TDate>(ctx: DatePickerContext<TDate>): DatePickerState<TDate> {
  return stateAt(ctx.dateUtils, getDatePickerLevel(ctx.view, ctx.shown), getDatePickerAnchor(ctx));
}

/** One page back (-1) or forward (1): a month, a year or {@link DATE_PICKER_YEARS} years. */
export function shiftDatePicker<TDate>(
  ctx: DatePickerContext<TDate>,
  state: DatePickerState<TDate>,
  direction: -1 | 1
): DatePickerState<TDate> {
  return stateAt(ctx.dateUtils, state.level, shiftUnit(ctx.dateUtils, state.level, state.focused, direction, true));
}

function shiftUnit<TDate>(
  dateUtils: DateAdapter<TDate>,
  level: DatePickerLevel,
  date: TDate,
  count: number,
  byPage: boolean
): TDate {
  if (level === "days") return byPage ? dateUtils.addMonths(date, count) : dateUtils.addDays(date, count);
  if (level === "months") return byPage ? dateUtils.addYears(date, count) : dateUtils.addMonths(date, count);
  return dateUtils.addYears(date, byPage ? count * DATE_PICKER_YEARS : count);
}

/** The picker zoomed out from the title: days → months → years. Null at the years. */
export function zoomOutDatePicker<TDate>(
  ctx: DatePickerContext<TDate>,
  state: DatePickerState<TDate>
): DatePickerState<TDate> | null {
  const parent = PARENT_LEVEL[state.level];
  return parent ? stateAt(ctx.dateUtils, parent, state.focused) : null;
}

/**
 * The picker zoomed back in by one level towards the view's own, on the focused unit (Escape).
 * Null at the view's own level: there is nothing to go back to, the picker closes.
 */
export function zoomInDatePicker<TDate>(
  ctx: DatePickerContext<TDate>,
  state: DatePickerState<TDate>
): DatePickerState<TDate> | null {
  const child = CHILD_LEVEL[state.level];
  if (!child || state.level === getDatePickerLevel(ctx.view, ctx.shown)) return null;
  return stateAt(ctx.dateUtils, child, focusIn(ctx, child, state.focused));
}

/** The cell to focus inside the unit `date` when zooming in to `level`: the anchor if it is there. */
function focusIn<TDate>(ctx: DatePickerContext<TDate>, level: DatePickerLevel, date: TDate): TDate {
  const { dateUtils } = ctx;
  const anchor = getDatePickerAnchor(ctx);
  const inside = level === "days" ? dateUtils.isSameMonth(anchor, date) : dateUtils.isSameYear(anchor, date);
  return inside ? anchor : date;
}

/** A click on a cell: commits at the view's own level, zooms in above it. */
export function pickDatePicker<TDate>(
  ctx: DatePickerContext<TDate>,
  state: DatePickerState<TDate>,
  date: TDate
): DatePickerPick<TDate> {
  if (state.level === getDatePickerLevel(ctx.view, ctx.shown)) {
    return { type: "commit", date: unitStart(ctx.dateUtils, state.level, date) };
  }
  const child = CHILD_LEVEL[state.level];
  if (!child) return { type: "commit", date };
  return { type: "zoom", state: stateAt(ctx.dateUtils, child, focusIn(ctx, child, date)) };
}

/**
 * The picker after a key in its grid, or null for a key it does not handle (Enter and Space
 * press the focused button). Arrows move by a cell or a row, Home and End to the row's ends,
 * Page Up and Page Down by a page (with Shift, a year among the days).
 */
export function moveDatePickerFocus<TDate>(
  ctx: DatePickerContext<TDate>,
  state: DatePickerState<TDate>,
  key: string,
  shiftKey = false
): DatePickerState<TDate> | null {
  const { dateUtils } = ctx;
  const { level, focused } = state;
  const columns = DATE_PICKER_COLUMNS[level];
  const column = getColumn(ctx, level, focused);

  let next: TDate;
  switch (key) {
    case "ArrowLeft":
      next = shiftUnit(dateUtils, level, focused, -1, false);
      break;
    case "ArrowRight":
      next = shiftUnit(dateUtils, level, focused, 1, false);
      break;
    case "ArrowUp":
      next = shiftUnit(dateUtils, level, focused, -columns, false);
      break;
    case "ArrowDown":
      next = shiftUnit(dateUtils, level, focused, columns, false);
      break;
    case "Home":
      next = shiftUnit(dateUtils, level, focused, -column, false);
      break;
    case "End":
      next = shiftUnit(dateUtils, level, focused, columns - 1 - column, false);
      break;
    case "PageUp":
    case "PageDown": {
      const direction = key === "PageUp" ? -1 : 1;
      next =
        shiftKey && level === "days"
          ? dateUtils.addYears(focused, direction)
          : shiftUnit(dateUtils, level, focused, direction, true);
      break;
    }
    default:
      return null;
  }
  return stateAt(dateUtils, level, next);
}

/** Column of `date` in its row. */
function getColumn<TDate>(ctx: DatePickerContext<TDate>, level: DatePickerLevel, date: TDate): number {
  const { dateUtils, startWeek } = ctx;
  if (level === "days") return (dateUtils.getWeekDay(date) - startWeek + 7) % 7;
  if (level === "months") return dateUtils.getMonths(date) % 3;
  const first = dateUtils.getYears(getDatePickerPage(dateUtils, level, date));
  return (dateUtils.getYears(date) - first) % 3;
}

const capitalize = (text: string, locale: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

/** What to render for `state`. */
export function getDatePickerModel<TDate>(
  ctx: DatePickerContext<TDate>,
  state: DatePickerState<TDate>
): DatePickerModel<TDate> {
  const { dateUtils, startWeek } = ctx;
  const { level, page, focused } = state;
  const { toMillis, isSameDay, isSameMonth, isSameYear } = dateUtils;
  const today = dateUtils.getToday();
  const anchor = getDatePickerAnchor(ctx);
  const year = intlFormat(dateUtils, { year: "numeric" });
  // a pick is of the whole week, but where some days are shown in a row: they begin at the day picked
  const isWeekPick = level === "days" && isWholeWeek(ctx);

  const cell = (
    date: TDate,
    label: string,
    ariaLabel: string,
    flags: Partial<DatePickerCell<TDate>>
  ): DatePickerCell<TDate> => ({
    key: String(toMillis(date)),
    date,
    label,
    ariaLabel,
    isToday: false,
    isSelected: false,
    isOutside: false,
    isFocused: false,
    isRangeStart: false,
    isRangeEnd: false,
    ...flags,
  });

  const chunk = (cells: DatePickerCell<TDate>[], size: number) =>
    Array.from({ length: Math.ceil(cells.length / size) }, (_, idx) => cells.slice(idx * size, (idx + 1) * size));

  if (level === "days") {
    const fullDate = intlFormat(dateUtils, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const grid = getMonthGrid(dateUtils, page, startWeek);
    // only where the picker opens at the days: a day, or the days of a week as a band
    const isOwnLevel = getDatePickerLevel(ctx.view, ctx.shown) === level;
    const selected = grid.map((date) => isOwnLevel && isInPeriod(ctx, date));
    const days = grid.map((date, idx) => {
      const isSelected = selected[idx];
      return cell(date, String(dateUtils.getMonthDay(date)), fullDate.format(toMillis(date)), {
        isToday: isSameDay(date, today),
        isSelected,
        isOutside: !isSameMonth(date, page),
        isFocused: isSameDay(date, focused),
        isRangeStart: isSelected && (idx % 7 === 0 || !selected[idx - 1]),
        isRangeEnd: isSelected && (idx % 7 === 6 || !selected[idx + 1]),
      });
    });
    return {
      level,
      title: formatMonthYear(dateUtils, page),
      canZoomOut: true,
      parentLevel: "months",
      isWeekPick,
      weekdays: days.slice(0, 7).map(({ date }) => dateUtils.weekDayShortName(dateUtils.getWeekDay(date))),
      rows: chunk(days, 7),
    };
  }

  if (level === "months") {
    const short = intlFormat(dateUtils, { month: "short" });
    // with the month as it is shown: see `labels.ts`
    const shortWithYear = intlFormat(dateUtils, { month: "short", year: "numeric" });
    const months = Array.from({ length: 12 }, (_, idx) => {
      const date = dateUtils.addMonths(page, idx);
      const isSelected = isSameMonth(date, anchor);
      return cell(
        date,
        capitalize(short.format(toMillis(date)), dateUtils.locale),
        shortWithYear.format(toMillis(date)),
        {
          isToday: isSameMonth(date, today),
          isSelected,
          isFocused: isSameMonth(date, focused),
          isRangeStart: isSelected,
          isRangeEnd: isSelected,
        }
      );
    });
    return {
      level,
      title: year.format(toMillis(page)),
      canZoomOut: true,
      parentLevel: "years",
      isWeekPick,
      weekdays: [],
      rows: chunk(months, 3),
    };
  }

  const years = Array.from({ length: DATE_PICKER_YEARS }, (_, idx) => {
    const date = dateUtils.addYears(page, idx);
    const label = year.format(toMillis(date));
    const isSelected = isSameYear(date, anchor);
    return cell(date, label, label, {
      isToday: isSameYear(date, today),
      isSelected,
      isFocused: isSameYear(date, focused),
      isRangeStart: isSelected,
      isRangeEnd: isSelected,
    });
  });
  const last = dateUtils.addYears(page, DATE_PICKER_YEARS - 1);
  return {
    level,
    title: `${year.format(toMillis(page))} – ${year.format(toMillis(last))}`,
    canZoomOut: false,
    parentLevel: null,
    isWeekPick,
    weekdays: [],
    rows: chunk(years, 3),
  };
}

/** Accessible names of the picker's buttons at `level`: its page arrows and its title. */
export function getDatePickerLabels(
  messages: CalendarMessages,
  level: DatePickerLevel
): { previous: string; next: string; zoomOut: string | undefined } {
  if (level === "days") {
    return { previous: messages.previousMonth, next: messages.nextMonth, zoomOut: messages.chooseMonth };
  }
  if (level === "months") {
    return { previous: messages.previousYear, next: messages.nextYear, zoomOut: messages.chooseYear };
  }
  return { previous: messages.previousYears, next: messages.nextYears, zoomOut: undefined };
}

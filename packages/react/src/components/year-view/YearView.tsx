import { useMemo, useRef, useState } from "react";
import type { HTMLAttributes, KeyboardEvent, ReactNode } from "react";

import {
  cx,
  formatMonthName,
  getDayKey,
  getMonthGrid,
  getWeekdayNames,
  getYearDayTarget,
  getYearFocusDay,
  getYearMonths,
  groupEventsByDay,
  YEAR_VIEW_KEY_STEPS,
  type CalendarDate,
} from "@weekwise/core";

import { useCalendarDateUtils } from "../../date-localization";
import { useEventCallback, useToday } from "../../hooks";
import { useCalendarContext } from "../../contexts/CalendarContext";

import styles from "./YearView.module.css";

export type YearViewProps = HTMLAttributes<HTMLDivElement> & {
  /** The mark under a day's number in place of the dot of a day with events. */
  renderDay?: (date: CalendarDate, items: unknown[]) => ReactNode;
  /** A day was clicked; without it the day opens in the day, week or month view. */
  onDayClick?: (date: CalendarDate) => void;
};

/** Events in a day from which its dot is strong. */
const MANY_EVENTS = 3;

/**
 * The twelve months of a year, each a small grid of days: a dot marks a day with events. A day
 * opens in the day view (else week, else month), a month's name in the month view. One day is in
 * the tab order; the arrow keys move between days.
 */
export default function YearView(props: YearViewProps) {
  const { className, renderDay, onDayClick, ...rootProps } = props;

  const { viewValue, views, eventMap, startWeek, changeView, changeViewValue } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const { getMonthDay, isSameMonth, isToday, toMillis } = dateUtils;
  // re-render at midnight so the highlighted day follows the date
  useToday();

  const rootRef = useRef<HTMLDivElement>(null);
  const months = useMemo(() => getYearMonths(dateUtils, viewValue), [dateUtils, viewValue]);
  const grids = useMemo(
    () => months.map((month) => getMonthGrid(dateUtils, month, startWeek)),
    [dateUtils, months, startWeek]
  );
  const weekdayNames = useMemo(() => getWeekdayNames(dateUtils, startWeek), [dateUtils, startWeek]);
  const dayEvents = useMemo(() => groupEventsByDay(eventMap, dateUtils), [dateUtils, eventMap]);

  // the day in the tab order: today in this year, else 1 January, until another is focused
  const [focused, setFocused] = useState<{ year: number; day: number } | null>(null);
  const focusedDay =
    focused && focused.year === toMillis(viewValue) ? focused.day : toMillis(getYearFocusDay(dateUtils, viewValue));

  const dayTarget = getYearDayTarget(views);
  const canOpenMonth = views.includes("month");

  const openDay = useEventCallback((date: CalendarDate) => {
    if (onDayClick) {
      onDayClick(date);
    } else if (dayTarget) {
      changeView(dayTarget);
      changeViewValue(date, dayTarget);
    }
  });

  const openMonth = useEventCallback((month: CalendarDate) => {
    changeView("month");
    changeViewValue(month, "month");
  });

  const handleKeyDown = useEventCallback((event: KeyboardEvent<HTMLButtonElement>, date: CalendarDate) => {
    const step = YEAR_VIEW_KEY_STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const target = dateUtils.addDays(date, step);
    // the days of the year shown only: the toolbar goes to another year
    if (!dateUtils.isSameYear(target, viewValue)) return;
    const millis = toMillis(dateUtils.getStartOfDay(target));
    setFocused({ year: toMillis(viewValue), day: millis });
    rootRef.current?.querySelector<HTMLElement>(`[data-ww-day="${millis}"]`)?.focus();
  });

  const renderMark = (date: CalendarDate) => {
    const items = dayEvents.get(getDayKey(dateUtils, date)) ?? [];
    if (renderDay) {
      return renderDay(
        date,
        items.map((event) => event.value)
      );
    }
    if (items.length === 0) return null;
    return <span className={cx(styles.root__dot, { [styles.root__dot_isStrong]: items.length >= MANY_EVENTS })} />;
  };

  const days = (month: CalendarDate, grid: CalendarDate[]) =>
    grid.map((date) => {
      const millis = toMillis(date);
      if (!isSameMonth(date, month)) return <span key={millis} aria-hidden="true" />;
      return (
        <button
          key={millis}
          type="button"
          className={styles.root__day}
          data-ww-day={millis}
          data-is-today={isToday(date) ? true : undefined}
          aria-current={isToday(date) ? "date" : undefined}
          aria-label={dateUtils.format(date, "dateLong")}
          tabIndex={millis === focusedDay ? 0 : -1}
          disabled={!onDayClick && !dayTarget}
          onClick={() => openDay(date)}
          onKeyDown={(event) => handleKeyDown(event, date)}
          onFocus={() => setFocused({ year: toMillis(viewValue), day: millis })}
        >
          <span className={styles.root__dayNumber}>{getMonthDay(date)}</span>
          <span className={styles.root__dayMark}>{renderMark(date)}</span>
        </button>
      );
    });

  return (
    <div {...rootProps} ref={rootRef} className={cx(className, styles.root)}>
      <div className={styles.root__months}>
        {months.map((month, monthIndex) => {
          const name = formatMonthName(dateUtils, month);
          return (
            <section key={toMillis(month)} className={styles.root__month} aria-label={name}>
              <h3 className={styles.root__monthTitle}>
                {canOpenMonth ? (
                  <button type="button" className={styles.root__monthButton} onClick={() => openMonth(month)}>
                    {name}
                  </button>
                ) : (
                  name
                )}
              </h3>
              <div className={styles.root__grid}>
                {weekdayNames.map((weekdayName) => (
                  <span key={weekdayName} className={styles.root__weekday} aria-hidden="true">
                    {weekdayName}
                  </span>
                ))}
                {days(month, grids[monthIndex])}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

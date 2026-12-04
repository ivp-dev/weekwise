import { useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { arrangeMonthWeek, cx, getMonthGrid, getWeekdayNames, type CalendarDate, type MonthBar } from "@weekwise/core";

import { useCalendarDateUtils } from "../../date-localization";
import { useToday } from "../../hooks";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";

import DragOverlay from "../drag-overlay";

import { cssVariables, MAX_LANES, splitIntoWeeks } from "./MonthView.utils";
import MonthViewWeek from "./MonthViewWeek";
import useMonthResize from "./useMonthResize";

import styles from "./MonthView.module.css";

export type MonthViewProps = HTMLAttributes<HTMLDivElement>;

const NO_BARS: MonthBar<unknown, CalendarDate>[] = [];

/**
 * Month grid: 6 weeks of day cells. An event is one bar across the days it covers in a
 * week; the bar's edges stretch it into other days.
 */
export default function MonthView(props: MonthViewProps) {
  const { className, style, ...rootProps } = props;

  const { viewValue, eventMap, startWeek, disabled, getIsDayDisabled, onEventChange } =
    useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  // re-render at midnight so the highlighted day follows the date
  useToday();

  const viewportRef = useRef<HTMLDivElement>(null);

  const days = useMemo(
    () => getMonthGrid(dateUtils, viewValue, startWeek),
    [dateUtils, startWeek, viewValue]
  );
  const weeks = useMemo(() => splitIntoWeeks(days), [days]);
  const weekdayNames = useMemo(() => getWeekdayNames(dateUtils, startWeek), [dateUtils, startWeek]);

  const resize = useMonthResize({
    days,
    viewportRef,
    dateUtils,
    eventMap,
    disabled,
    getIsDayDisabled,
    onEventChange,
  });

  const layouts = useMemo(
    () => weeks.map((week) => arrangeMonthWeek(eventMap, dateUtils, week, MAX_LANES)),
    [dateUtils, eventMap, weeks]
  );
  // while an event is resized, the grid shows its new range
  const shownLayouts = useMemo(
    () =>
      resize.eventMap === eventMap
        ? layouts
        : weeks.map((week) => arrangeMonthWeek(resize.eventMap, dateUtils, week, MAX_LANES)),
    [dateUtils, eventMap, layouts, resize.eventMap, weeks]
  );

  const contextValue = useMemo(() => ({ viewportRef }), []);

  return (
    <CalendarViewportContext.Provider value={contextValue}>
      <div
        {...rootProps}
        className={cx(className, styles.root, {
          [styles.root_isResizing]: resize.resizingKey !== undefined,
        })}
        style={cssVariables({ "--ww-month-lanes": MAX_LANES }, style)}
      >
        <div className={styles.root__head}>
          {weekdayNames.map((weekdayName) => (
            <div key={weekdayName} className={styles.root__weekday}>
              {weekdayName}
            </div>
          ))}
        </div>
        <div className={styles.root__body}>
          <div ref={viewportRef} className={styles.root__viewport}>
            {weeks.map((week, weekIndex) => (
              <MonthViewWeek
                key={dateUtils.toMillis(week[0])}
                days={week}
                firstDayIndex={weekIndex * 7}
                layout={shownLayouts[weekIndex]}
                sourceBars={
                  resize.resizingKey === undefined
                    ? NO_BARS
                    : layouts[weekIndex].bars.filter((bar) => bar.key === resize.resizingKey)
                }
                resizingKey={resize.resizingKey}
                resize={resize.actions}
              />
            ))}
          </div>
        </div>
      </div>
      <DragOverlay showPreview={false} />
    </CalendarViewportContext.Provider>
  );
}

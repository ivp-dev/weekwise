import { useMemo, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";

import {
  arrangeMonthWeek,
  cx,
  getDayKey,
  getMonthGrid,
  getWeekdayNames,
  groupEventsByDay,
  type CalendarDate,
  type MonthBar,
  type MonthWeekLayout,
} from "@weekwise/core";

import { useCalendarDateUtils } from "../../date-localization";
import { useCurrentRef, useEventCallback, useRefList, useToday } from "../../hooks";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";

import DragOverlay from "../drag-overlay";

import { cssVariables, MAX_LANES, splitIntoWeeks } from "./MonthView.utils";
import MonthViewWeek from "./MonthViewWeek";
import useMonthLanes from "./useMonthLanes";
import useMonthResize from "./useMonthResize";

import styles from "./MonthView.module.css";

export type MonthViewProps = HTMLAttributes<HTMLDivElement> & {
  /** Content of a day in place of its event bars; without it the view draws a bar per event. */
  renderDay?: (date: CalendarDate, items: unknown[]) => ReactNode;
  /** A day was clicked, or Enter or Space was pressed on it, outside its events. */
  onDayClick?: (date: CalendarDate) => void;
};

const NO_BARS: MonthBar<unknown, CalendarDate>[] = [];
const NO_LAYOUT: MonthWeekLayout<unknown, CalendarDate> = { bars: NO_BARS, hidden: [0, 0, 0, 0, 0, 0, 0] };

/**
 * Month grid: 6 weeks of day cells. An event is one bar across the days it covers in a
 * week; the bar's edges stretch it into other days.
 */
export default function MonthView(props: MonthViewProps) {
  const { className, style, renderDay, onDayClick, ...rootProps } = props;

  const { viewValue, eventMap, startWeek, disabled, getIsDayDisabled, onEventChange } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  // re-render at midnight so the highlighted day follows the date
  useToday();

  const viewportRef = useRef<HTMLDivElement>(null);
  // the day cells by index in the grid: resizing an event picks its day among them
  const cells = useRefList<HTMLDivElement>();

  const days = useMemo(() => getMonthGrid(dateUtils, viewValue, startWeek), [dateUtils, startWeek, viewValue]);
  const weeks = useMemo(() => splitIntoWeeks(days), [days]);
  const weekdayNames = useMemo(() => getWeekdayNames(dateUtils, startWeek), [dateUtils, startWeek]);

  const resize = useMonthResize({
    days,
    viewportRef,
    cellsRef: cells.elements,
    dateUtils,
    eventMap,
    disabled,
    getIsDayDisabled,
    onEventChange,
  });

  const lanes = useMonthLanes(viewportRef, MAX_LANES);

  // the renderer is read when drawn: a new function each render does not rebuild the layout
  const dayRendererRef = useCurrentRef(renderDay);
  const hasDayRenderer = Boolean(renderDay);
  const handleDayClick = useEventCallback((date: CalendarDate) => onDayClick?.(date));

  // the user's day content takes the place of the bars
  const layouts = useMemo(
    () => weeks.map((week) => (hasDayRenderer ? NO_LAYOUT : arrangeMonthWeek(eventMap, dateUtils, week, lanes))),
    [dateUtils, eventMap, hasDayRenderer, lanes, weeks]
  );
  const dayEvents = useMemo(
    () => (hasDayRenderer ? groupEventsByDay(eventMap, dateUtils) : undefined),
    [dateUtils, eventMap, hasDayRenderer]
  );
  const renderDayContent = dayEvents
    ? (day: CalendarDate) =>
        dayRendererRef.current?.(
          day,
          (dayEvents.get(getDayKey(dateUtils, day)) ?? []).map((event) => event.value)
        )
    : undefined;
  // while an event is resized, the grid shows its new range
  const shownLayouts = useMemo(
    () =>
      resize.eventMap === eventMap || hasDayRenderer
        ? layouts
        : weeks.map((week) => arrangeMonthWeek(resize.eventMap, dateUtils, week, lanes)),
    [dateUtils, eventMap, hasDayRenderer, lanes, layouts, resize.eventMap, weeks]
  );

  const contextValue = useMemo(() => ({ viewportRef }), []);

  return (
    <CalendarViewportContext.Provider value={contextValue}>
      <div
        {...rootProps}
        className={cx(className, styles.root, {
          [styles.root_isResizing]: resize.resizingKey !== undefined,
        })}
        style={cssVariables({ "--ww-month-lanes": lanes }, style)}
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
                cellRef={cells.refAt}
                layout={shownLayouts[weekIndex]}
                sourceBars={
                  resize.resizingKey === undefined
                    ? NO_BARS
                    : layouts[weekIndex].bars.filter((bar) => bar.key === resize.resizingKey)
                }
                lanes={lanes}
                resizingKey={resize.resizingKey}
                resize={resize.actions}
                renderDayContent={renderDayContent}
                onDayClick={onDayClick ? handleDayClick : undefined}
              />
            ))}
          </div>
        </div>
      </div>
      <DragOverlay className={styles.root__dragOverlay} showPreview={false} />
    </CalendarViewportContext.Provider>
  );
}

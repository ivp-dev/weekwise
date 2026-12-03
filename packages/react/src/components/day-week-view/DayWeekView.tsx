import { useCallback, useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useDateUtils, useMessages } from "../../date-localization";
import { useMergedRefs, useScrollBarSize, useToday } from "../../hooks";

import type { EventData } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";
import DayWeekViewContext from "../../contexts/DayWeekViewContext";
import {
  arrangeEventsByDay,
  buildTimeRows,
  cx,
  getTimeFrame as getDayTimeFrame,
  getVisibleDays,
  type MeasuredEventData,
  type TimeRowData,
} from "@weekwise/core";

import DayWeekDrawer from "../day-week-drawer";
import DayWeekEvent from "../day-week-event";
import DragOverlay from "../drag-overlay";
import type { CSSVarStyle } from "../../utils/css";

import styles from "./DayWeekView.module.css";

export type DayWeekViewProps = HTMLAttributes<HTMLDivElement> & {
  rowHeight?: number;
};

export interface DayWeekHeaderCellData {
  day: number;
  events: MeasuredEventData[];
  weekDayName: string;
  weekDayNumber: number;
  isToday: boolean;
  attributes?: Record<string, string | number | boolean>;
  targetDate: Date;
}

export type { MeasuredEventData, TimeRowData };

export interface EventGroup {
  date: Date;
  events: EventData[];
}

export interface EventArrangedGroup {
  date: Date;
  events: MeasuredEventData[];
}

export interface DayWeekViewDropTargetData {
  date: Date;
}

export default function DayWeekView({ rowHeight = 60, ...props }: DayWeekViewProps) {
  const {
    viewValue,
    hourMin,
    hourMax,
    view,
    eventMap,
    preventOutBoundsChanges,
    eventRenderer,
    timeStep,
    scrollable,
    hideMinMaxTime,
  } = useCalendarContext();

  const dateUtils = useDateUtils();
  const messages = useMessages();
  const { getMonthDay, getWeekDay, isToday, weekDayShortName, isSameDate } = dateUtils;
  const today = useToday();

  const viewportRef = useRef<HTMLDivElement>(null);

  const timeRows = useMemo(
    () => buildTimeRows(dateUtils, timeStep, { hourMin, hourMax, hideMinMaxTime }, preventOutBoundsChanges),
    [dateUtils, timeStep, hourMin, hourMax, hideMinMaxTime, preventOutBoundsChanges]
  );

  const eventGroups = useMemo<EventArrangedGroup[]>(
    () => arrangeEventsByDay(eventMap, dateUtils, rowHeight * timeRows.length),
    [eventMap, dateUtils, rowHeight, timeRows.length]
  );

  const getTimeFrame = useCallback<(date: Date) => [number, number]>(
    (targetDate: Date) => getDayTimeFrame(dateUtils, targetDate, { hourMin, hourMax, hideMinMaxTime }),
    [dateUtils, hideMinMaxTime, hourMax, hourMin]
  );

  const weekDays = useMemo(
    () =>
      getVisibleDays(dateUtils, view, viewValue).map<DayWeekHeaderCellData>((date) => {
        const weekDayNumber = getWeekDay(date);
        const today = isToday(date);
        const eventsByDay = eventGroups.find((group) => isSameDate(group.date, date))?.events ?? [];
        return {
          attributes: today ? { ["data-is-today"]: true } : undefined,
          events: eventsByDay,
          day: getMonthDay(date),
          isToday: today,
          targetDate: date,
          weekDayName: weekDayShortName(weekDayNumber),
          weekDayNumber,
        };
      }),
    [
      today,
      dateUtils,
      eventGroups,
      getMonthDay,
      getWeekDay,
      isSameDate,
      isToday,
      view,
      viewValue,
      weekDayShortName,
    ]
  );

  const scrollbarSize = useScrollBarSize();

  const rootProps = props;

  const headClassName = styles.root__head;
  const bodyClassName = styles.root__body;
  const viewportClassName = styles.root__viewport;
  const columnClassName = styles.root__column;
  const headerCellClassName = styles.root__headerCell;
  const headerCellDayClassName = styles.root__headerCellDay;
  const rowClassName = styles.root__row;
  const timeClassName = styles.root__rowHeadTime;
  const timeStepClassName = styles.root__timeStep;

  const handleViewportRef = useMergedRefs(viewportRef);

  const contextValue = useMemo(
    () => ({ viewportRef, getTimeFrame }),
    [viewportRef, getTimeFrame]
  );

  const viewportContextValue = useMemo(() => ({ viewportRef }), [viewportRef]);

  const renderEvent = (eventData: MeasuredEventData, idx: number) => {
    return (
      <DayWeekEvent key={eventData.key} data-idx={idx} eventData={eventData}>
        {eventRenderer.current?.(eventData.value, view)}
      </DayWeekEvent>
    );
  };

  return (
    <DayWeekViewContext.Provider value={contextValue}>
      <CalendarViewportContext.Provider value={viewportContextValue}>
        <>
          <div
            {...rootProps}
            className={cx(rootProps.className, styles.root, {
              [styles.root_scrollable]: scrollable,
            })}
            style={{
              ...rootProps.style,
              ["--calendar-column-count"]: weekDays.length,
              ["--scrollbar-width"]: scrollbarSize.width,
              ["--scrollbar-height"]: scrollbarSize.height,
            } as CSSVarStyle}
          >
            <div className={headClassName}>
              <div className={headerCellClassName} />
              {weekDays.map((weekDay) => (
                <div key={weekDay.weekDayNumber} className={headerCellClassName} {...weekDay.attributes}>
                  <span className={headerCellDayClassName}>{weekDay.day}</span>
                  <span className={styles.root__headerCellLabel}>
                    <span className={styles.root__headerCellName}>{weekDay.weekDayName}</span>
                    {weekDay.isToday && <span className={styles.root__headerCellToday}>{messages.today}</span>}
                  </span>
                </div>
              ))}
            </div>
            <div className={bodyClassName}>
              <div
                ref={handleViewportRef}
                className={viewportClassName}
                style={{ height: timeRows.length * rowHeight }}
              >
                <div className={columnClassName}>
                  {timeRows.map(({ time, value, steps }, idx) => (
                    <div
                      key={value}
                      className={rowClassName}
                      style={{
                        height: rowHeight,
                        ["--translateY"]: idx * rowHeight,
                        ["--calendar-rows-count"]: steps.length,
                      } as CSSVarStyle}
                    >
                      <time className={timeClassName}>{time}</time>
                      {steps.map(([step, , overTime]) => (
                        <div
                          key={step}
                          className={cx(timeStepClassName, {
                            [styles.root__timeStep_overTime]: overTime,
                          })}
                        />
                      ))}
                    </div>
                  ))}
                </div>
                {weekDays.map((weekDay) => (
                  <div key={weekDay.weekDayNumber} className={columnClassName} {...weekDay.attributes}>
                    <DayWeekDrawer id={`${weekDay.weekDayNumber}`} targetDate={weekDay.targetDate}>
                      {weekDay.events.map((eventData, idx) => renderEvent(eventData, idx))}
                    </DayWeekDrawer>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DragOverlay />
        </>
      </CalendarViewportContext.Provider>
    </DayWeekViewContext.Provider>
  );
}
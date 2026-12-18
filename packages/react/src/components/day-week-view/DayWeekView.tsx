import type { CalendarDate } from "@weekwise/core";
import { useCallback, useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useMergedRefs, useRefList, useScrollBarSize, useToday } from "../../hooks";
import useEventResize from "../../hooks/useEventResize";
import useOpenDay from "../../hooks/useOpenDay";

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
  ROW_HEIGHTS,
  splitIntoDays,
  type MeasuredEventData as CoreMeasuredEventData,
  type TimeRowData,
} from "@weekwise/core";

import DayWeekDrawer from "../day-week-drawer";
import DayWeekEvent from "../day-week-event";
import DragOverlay from "../drag-overlay";
import PointerPopover from "../pointer-popover";
import { DayWeekEventPreview } from "../day-week-event";
import type { CSSVarStyle } from "../../utils/css";

import AllDayRow from "./AllDayRow";
import HiddenEvents from "./HiddenEvents";
import useTimeColumnWidth from "./useTimeColumnWidth";

import styles from "./DayWeekView.module.css";

export type DayWeekViewProps = HTMLAttributes<HTMLDivElement> & {
  /** Height of an hour, in pixels. Defaults to the one of the calendar's size. */
  rowHeight?: number;
};

export interface DayWeekHeaderCellData {
  day: number;
  events: MeasuredEventData[];
  weekDayName: string;
  weekDayNumber: number;
  isToday: boolean;
  attributes?: Record<string, string | number | boolean>;
  targetDate: CalendarDate;
}

/** A laid-out event in a day column; its dates are the adapter's, only the adapter reads them. */
export type MeasuredEventData = CoreMeasuredEventData<unknown, CalendarDate>;

/**
 * What a day/week event carries while dragged. Dragged items travel as JSON, so the date
 * is a timestamp: not every date type survives JSON.
 */
export type DayWeekDragItem = Omit<MeasuredEventData, "rect" | "date"> & { date: number };

export type { TimeRowData };

export interface EventGroup {
  date: CalendarDate;
  events: EventData[];
}

export interface EventArrangedGroup {
  date: CalendarDate;
  events: MeasuredEventData[];
}

export interface DayWeekViewDropTargetData {
  date: CalendarDate;
  /** A day of the row of all-day events (`true`), or of the timeline: what a dropped event becomes. */
  allDay: boolean;
}

/** Width of the time column when `--ww-time-column` is not set, per calendar size. */
const TIME_COLUMN_WIDTH = { regular: 64, compact: 44, narrow: 40 } as const;

export default function DayWeekView({ rowHeight: rowHeightProp, ...props }: DayWeekViewProps) {
  const {
    viewValue,
    hourMin,
    hourMax,
    view,
    eventMap,
    allDayRow,
    preventOutBoundsChanges,
    eventRenderer,
    timeStep,
    scrollable,
    size,
    hideMinMaxTime,
    disabled,
    getIsDayDisabled,
    onEventChange,
    pointerPreviewRenderer,
  } = useCalendarContext();

  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const { getMonthDay, getWeekDay, isToday, weekDayShortName } = dateUtils;
  const today = useToday();
  const openDay = useOpenDay(view);

  const rowHeight = rowHeightProp ?? ROW_HEIGHTS[size];
  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // the day columns by day index: resizing an event picks its day among them
  const columns = useRefList<HTMLDivElement>();

  const timeRows = useMemo(
    () => buildTimeRows(dateUtils, timeStep, { hourMin, hourMax, hideMinMaxTime }, preventOutBoundsChanges),
    [dateUtils, timeStep, hourMin, hourMax, hideMinMaxTime, preventOutBoundsChanges]
  );

  const timeLabels = useMemo(() => timeRows.map(({ time }) => time), [timeRows]);
  // the time labels by row: the time column is as wide as the longest of them needs
  const timeLabelElements = useRefList<HTMLTimeElement>();
  const timeColumnWidth = useTimeColumnWidth(rootRef, timeLabelElements.elements, timeLabels, TIME_COLUMN_WIDTH[size]);

  const days = useMemo(() => getVisibleDays(dateUtils, view, viewValue), [dateUtils, view, viewValue]);
  const bounds = useMemo(() => ({ hourMin, hourMax, hideMinMaxTime }), [hourMin, hourMax, hideMinMaxTime]);

  // Laid out in minutes (rects are percentages of the timeline).
  const eventGroups = useMemo<EventArrangedGroup[]>(
    () => arrangeEventsByDay(eventMap, dateUtils, timeRows.length * 60, days, bounds),
    [eventMap, dateUtils, timeRows.length, days, bounds]
  );

  const eventColumns = useMemo(() => eventGroups.map(({ events }) => events), [eventGroups]);

  const {
    state: resizing,
    actions: resize,
    previewOf,
  } = useEventResize({
    days,
    viewportRef,
    columnsRef: columns.elements,
    dateUtils,
    bounds,
    timeStep,
    preventOutBoundsChanges,
    disabled,
    getIsDayDisabled,
    eventMap: eventMap,
    onEventChange,
  });

  // The resized event, one part per day its new range covers.
  const resizeParts = useMemo(
    () => (resizing ? splitIntoDays(resizing.range[0], resizing.range[1], days.length, bounds) : []),
    [resizing, days.length, bounds]
  );
  const resizingEvent = resizing ? eventMap.get(resizing.key) : undefined;
  const resizingValue = resizingEvent?.value;

  const getTimeFrame = useCallback<(date: CalendarDate) => [number, number]>(
    (targetDate: CalendarDate) => getDayTimeFrame(dateUtils, targetDate, { hourMin, hourMax, hideMinMaxTime }),
    [dateUtils, hideMinMaxTime, hourMax, hourMin]
  );

  const weekDays = useMemo(
    () =>
      days.map<DayWeekHeaderCellData>((date, idx) => {
        const weekDayNumber = getWeekDay(date);
        const today = isToday(date);
        const eventsByDay = eventGroups[idx]?.events ?? [];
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
    [today, dateUtils, days, eventGroups, getMonthDay, getWeekDay, isToday, weekDayShortName]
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
    () => ({ viewportRef, getTimeFrame, pxPerMinute: rowHeight / 60, resize, resizing }),
    [viewportRef, getTimeFrame, rowHeight, resize, resizing]
  );

  const viewportContextValue = useMemo(() => ({ viewportRef }), [viewportRef]);

  const renderEvent = (eventData: MeasuredEventData, idx: number) => {
    return (
      <DayWeekEvent key={eventData.key} data-idx={idx} eventData={eventData}>
        {eventRenderer.current?.(eventData.value, view, {
          isStart: eventData.isStart,
          isEnd: eventData.isEnd,
          allDay: false,
          occurrence: eventData.occurrence,
        })}
      </DayWeekEvent>
    );
  };

  return (
    <DayWeekViewContext.Provider value={contextValue}>
      <CalendarViewportContext.Provider value={viewportContextValue}>
        <>
          <div
            {...rootProps}
            ref={rootRef}
            className={cx(rootProps.className, styles.root, {
              [styles.root_scrollable]: scrollable,
            })}
            style={
              {
                ...rootProps.style,
                ["--calendar-column-count"]: weekDays.length,
                ["--scrollbar-width"]: scrollbarSize.width,
                ["--scrollbar-height"]: scrollbarSize.height,
                ...(timeColumnWidth !== undefined && { ["--ww-time-column"]: `${timeColumnWidth}px` }),
              } as CSSVarStyle
            }
          >
            <div className={headClassName}>
              <div className={headerCellClassName} />
              {weekDays.map((weekDay) => {
                const content = (
                  <>
                    <span className={headerCellDayClassName}>{weekDay.day}</span>
                    <span className={styles.root__headerCellLabel}>
                      <span className={styles.root__headerCellName}>{weekDay.weekDayName}</span>
                      {weekDay.isToday && <span className={styles.root__headerCellToday}>{messages.today}</span>}
                    </span>
                  </>
                );
                // a day of the week opens in the day view
                return openDay ? (
                  <button
                    key={weekDay.weekDayNumber}
                    type="button"
                    className={cx(headerCellClassName, styles.root__headerCell_isButton)}
                    aria-label={dateUtils.format(weekDay.targetDate, "dateLong")}
                    aria-current={weekDay.isToday ? "date" : undefined}
                    onClick={() => openDay(weekDay.targetDate)}
                    {...weekDay.attributes}
                  >
                    {content}
                  </button>
                ) : (
                  <div key={weekDay.weekDayNumber} className={headerCellClassName} {...weekDay.attributes}>
                    {content}
                  </div>
                );
              })}
            </div>
            {allDayRow && <AllDayRow days={days} />}
            <div className={styles.root__main}>
              <div ref={bodyRef} className={bodyClassName}>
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
                        style={
                          {
                            height: rowHeight,
                            ["--translateY"]: idx * rowHeight,
                            ["--calendar-rows-count"]: steps.length,
                          } as CSSVarStyle
                        }
                      >
                        <time ref={timeLabelElements.refAt(idx)} className={timeClassName}>
                          {time}
                        </time>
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
                  {weekDays.map((weekDay, dayIndex) => (
                    <div
                      key={weekDay.weekDayNumber}
                      ref={columns.refAt(dayIndex)}
                      className={columnClassName}
                      data-day-index={dayIndex}
                      {...weekDay.attributes}
                    >
                      <DayWeekDrawer id={`${weekDay.weekDayNumber}`} targetDate={weekDay.targetDate}>
                        {weekDay.events.map((eventData, idx) => renderEvent(eventData, idx))}
                        {resizeParts
                          .filter((part) => part.dayIndex === dayIndex)
                          .map((part) => (
                            <DayWeekEventPreview key="resize" part={part} timelineMinutes={timeRows.length * 60}>
                              {resizingValue !== undefined
                                ? eventRenderer.current?.(resizingValue, view, {
                                    isStart: part.isStart,
                                    isEnd: part.isEnd,
                                    allDay: false,
                                    occurrence: resizingEvent?.occurrence,
                                  })
                                : null}
                            </DayWeekEventPreview>
                          ))}
                      </DayWeekDrawer>
                    </div>
                  ))}
                </div>
              </div>
              {scrollable && <HiddenEvents scrollerRef={bodyRef} columns={eventColumns} rowHeight={rowHeight} />}
            </div>
          </div>

          <DragOverlay pxPerMinute={rowHeight / 60} />
          {resizing && !resizing.blocked && (
            <PointerPopover coordinates={{ x: resizing.x, y: resizing.y }}>
              {(() => {
                const { date, top, duration } = previewOf(resizing.range);
                return pointerPreviewRenderer.current?.(date, top, duration);
              })()}
            </PointerPopover>
          )}
        </>
      </CalendarViewportContext.Provider>
    </DayWeekViewContext.Provider>
  );
}

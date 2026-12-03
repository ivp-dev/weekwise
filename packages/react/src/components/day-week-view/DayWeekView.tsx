import { useCallback, useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useDateUtils } from "../../date-localization";
import { useMergedRefs, useScrollBarSize } from "../../hooks";

import type { EventData } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";
import DayWeekViewContext from "../../contexts/DayWeekViewContext";
import { arrangeRects, cx } from "@weekwise/core";
import type { LayoutRect } from "@weekwise/core";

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

export interface TimeRowData {
  time: string;
  value: number;
  steps: [number, string, boolean][];
  attributes?: HTMLAttributes<HTMLDivElement>;
}

export interface EventGroup {
  date: Date;
  events: EventData<unknown>[];
}

export interface EventArrangedGroup {
  date: Date;
  events: MeasuredEventData[];
}

export interface MeasuredEventData extends EventData<unknown> {
  rect: LayoutRect;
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

  const { addDays, getMonthDay, getWeekDay, isToday, weekDayShortName, isSameDate, getNow } =
    useDateUtils();

  const viewportRef = useRef<HTMLDivElement>(null);

  const timeRows = useMemo(() => {
    let timeRows: TimeRowData[] = Array.from({ length: 24 }).map((_, hour) => ({
      time: hour > 9 ? `${hour}:00` : `0${hour}:00`,
      value: hour,
      steps: Array.from({ length: 60 / timeStep }).map((_, idx) => {
        const currentMinutes = hour * 60 + idx * timeStep;
        return [
          currentMinutes,
          "",
          preventOutBoundsChanges &&
            (currentMinutes < hourMin * 60 || currentMinutes >= hourMax * 60),
        ];
      }),
    }));

    if (hideMinMaxTime) {
      timeRows = timeRows.slice(Math.max(Math.floor(hourMin), 0), Math.min(hourMax, 24));
    }

    return timeRows;
  }, [timeStep, hourMin, hourMax, hideMinMaxTime, preventOutBoundsChanges]);

  const eventGroups = useMemo<EventArrangedGroup[]>(() => {
    const eventsByDay: EventGroup[] = [];
    for (const value of eventMap.values()) {
      const gdx = eventsByDay.findIndex((event) => isSameDate(value.date, event.date));
      if (gdx >= 0) {
        eventsByDay[gdx].events.push(value);
      } else {
        eventsByDay.push({ date: value.date, events: [value] });
      }
    }

    const eventToRect = (event: EventData<unknown>) => ({
      bag: event,
      height: event.duration,
      width: 100,
      x: 0,
      y: event.start,
    });

    return eventsByDay.map<EventArrangedGroup>((dayEvents) => {
      const events = dayEvents.events;
      const arrangedEvents: MeasuredEventData[] = arrangeRects(
        events.map(eventToRect),
        100,
        rowHeight * timeRows.length
      ).map(({ bag, ...rect }) => ({ ...bag, rect }));
      return { date: dayEvents.date, events: arrangedEvents };
    });
  }, [eventMap, isSameDate, rowHeight, timeRows.length]);

  const getTimeFrame = useCallback<(date: Date) => [number, number]>(
    (targetDate: Date) => {
      // bottom edge by default starts from hourMin in minutes
      let top = hourMin * 60;
      // if hideMinMaxTime is true it means container will be cutted from hourMin to hourMax
      // so we need to set bottom = 0 to compare transform.top correctly
      if (hideMinMaxTime) {
        top = 0;
      }

      let bottom = hourMax * 60;
      if (hideMinMaxTime) {
        bottom = (hourMax - hourMin) * 60;
      }

      // if date is today, set top to current time in minutes
      if (isToday(targetDate)) {
        // Get the current date and time
        const startFrom = getNow();
        // Set the time to min hour, midnight by default
        if (hideMinMaxTime) {
          startFrom.setHours(hourMin, 0, 0, 0);
        } else {
          startFrom.setHours(0, 0, 0, 0);
        }

        top = Math.floor((getNow().getTime() - startFrom.getTime()) / (1000 * 60));
      }

      return [top, bottom];
    },
    [getNow, hideMinMaxTime, hourMax, hourMin, isToday]
  );

  const weekDays = useMemo(
    () =>
      Array.from({ length: view === "day" ? 1 : 7 }).map<DayWeekHeaderCellData>((_, increment) => {
        const date = addDays(viewValue, increment);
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
      addDays,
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
                  {weekDay.weekDayName}
                  <span className={headerCellDayClassName} {...weekDay.attributes}>
                    {weekDay.day}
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
import { useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useDateUtils } from "../../date-localization";
import { cx } from "@weekwise/core";

import type { EventData } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";

import DragOverlay from "../drag-overlay";

import MonthViewDay from "./MonthViewDay";
import MonthViewEvent from "./MonthViewEvent";

import styles from "./MonthView.module.css";

export type MonthViewProps = HTMLAttributes<HTMLDivElement>;

const GRID_DAYS = 42;

export default function MonthView(props: MonthViewProps) {
  const { className, ...rootProps } = props;

  const { viewValue, eventMap, eventRenderer, view, startWeek } = useCalendarContext();
  const {
    addDays,
    getMonthDay,
    getStartOfDay,
    getStartOfMonth,
    getStartOfWeek,
    isSameMonth,
    isToday,
    weekDayShortName,
  } = useDateUtils();

  const viewportRef = useRef<HTMLDivElement>(null);

  const days = useMemo(() => {
    const startOfMonth = getStartOfMonth(viewValue);
    const gridStart = getStartOfWeek(startOfMonth, startWeek);
    return Array.from({ length: GRID_DAYS }, (_, index) => addDays(gridStart, index));
  }, [addDays, getStartOfMonth, getStartOfWeek, startWeek, viewValue]);

  const weeks = useMemo(() => {
    const weeks: Date[][] = [];
    for (let index = 0; index < days.length; index += 7) {
      weeks.push(days.slice(index, index + 7));
    }
    return weeks;
  }, [days]);

  const weekdayNames = useMemo(
    () => Array.from({ length: 7 }, (_, index) => weekDayShortName((startWeek + index) % 7)),
    [startWeek, weekDayShortName]
  );

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventData<unknown>[]>();
    for (const eventData of eventMap.values()) {
      const key = getStartOfDay(eventData.date).getTime().toString();
      const events = map.get(key) ?? [];
      events.push(eventData);
      map.set(key, events);
    }
    for (const events of map.values()) {
      events.sort((left, right) => left.start - right.start);
    }
    return map;
  }, [eventMap, getStartOfDay]);

  const contextValue = useMemo(() => ({ viewportRef }), [viewportRef]);

  return (
    <CalendarViewportContext.Provider value={contextValue}>
      <div {...rootProps} className={cx(className, styles.root)}>
        <div className={styles.root__head}>
          {weekdayNames.map((weekdayName, index) => (
            <div key={index} className={styles.root__weekday}>
              {weekdayName}
            </div>
          ))}
        </div>
        <div className={styles.root__body}>
          <div ref={viewportRef} className={styles.root__viewport}>
            {weeks.map((week, weekIndex) => (
              <div key={weekIndex} className={styles.root__week}>
                {week.map((day) => {
                  const key = getStartOfDay(day).getTime().toString();
                  const events = eventsByDay.get(key) ?? [];
                  const isOutside = !isSameMonth(day, viewValue);
                  const today = isToday(day);
                  const attributes = {
                    ...(isOutside ? { ["data-is-outside"]: true } : null),
                    ...(today ? { ["data-is-today"]: true } : null),
                  };

                  return (
                    <MonthViewDay key={day.getTime()} targetDate={day} {...attributes}>
                      <span className={styles.root__dayNumber}>{getMonthDay(day)}</span>
                      {events.slice(0, MAX_VISIBLE_EVENTS).map((eventData, index) => (
                        <MonthViewEvent key={eventData.key} data-idx={index} eventData={eventData}>
                          {eventRenderer.current?.(eventData.value, view)}
                        </MonthViewEvent>
                      ))}
                      {events.length > MAX_VISIBLE_EVENTS && (
                        <span className={styles.root__more}>
                          {`+${events.length - MAX_VISIBLE_EVENTS} more`}
                        </span>
                      )}
                    </MonthViewDay>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <DragOverlay showPreview={false} />
    </CalendarViewportContext.Provider>
  );
}

const MAX_VISIBLE_EVENTS = 3;
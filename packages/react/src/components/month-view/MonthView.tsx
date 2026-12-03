import { useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useDateUtils, useMessages } from "../../date-localization";
import { useToday } from "../../hooks";
import {
  cx,
  getDayKey,
  getMonthGrid,
  getWeekdayNames,
  groupEventsByDay,
} from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";

import DragOverlay from "../drag-overlay";

import MonthViewDay from "./MonthViewDay";
import MonthViewEvent from "./MonthViewEvent";

import styles from "./MonthView.module.css";

export type MonthViewProps = HTMLAttributes<HTMLDivElement>;

export default function MonthView(props: MonthViewProps) {
  const { className, ...rootProps } = props;

  const { viewValue, eventMap, eventRenderer, view, startWeek } = useCalendarContext();
  const dateUtils = useDateUtils();
  const messages = useMessages();
  const { getMonthDay, isSameMonth, isToday } = dateUtils;
  // re-render at midnight so the highlighted day follows the date
  useToday();

  const viewportRef = useRef<HTMLDivElement>(null);

  const days = useMemo(
    () => getMonthGrid(dateUtils, viewValue, startWeek),
    [dateUtils, startWeek, viewValue]
  );

  const weeks = useMemo(() => {
    const weeks: Date[][] = [];
    for (let index = 0; index < days.length; index += 7) {
      weeks.push(days.slice(index, index + 7));
    }
    return weeks;
  }, [days]);

  const weekdayNames = useMemo(
    () => getWeekdayNames(dateUtils, startWeek),
    [dateUtils, startWeek]
  );

  const eventsByDay = useMemo(
    () => groupEventsByDay(eventMap, dateUtils),
    [eventMap, dateUtils]
  );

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
                  const key = getDayKey(dateUtils, day);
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
                        <MonthViewEvent
                          key={eventData.key}
                          data-idx={index}
                          data-continues-before={eventData.isStart ? undefined : ""}
                          data-continues-after={eventData.isEnd ? undefined : ""}
                          eventData={eventData}
                          day={day}
                        >
                          {eventRenderer.current?.(eventData.value, view)}
                        </MonthViewEvent>
                      ))}
                      {events.length > MAX_VISIBLE_EVENTS && (
                        <span className={styles.root__more}>
                          {messages.more(events.length - MAX_VISIBLE_EVENTS)}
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
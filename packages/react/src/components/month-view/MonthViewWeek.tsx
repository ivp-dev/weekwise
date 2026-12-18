import { useRef } from "react";
import type { ReactNode } from "react";

import type { EventKey, MonthBar, MonthWeekLayout, CalendarDate } from "@weekwise/core";

import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useCalendarContext } from "../../contexts/CalendarContext";
import useOpenDay from "../../hooks/useOpenDay";

import { cssVariables } from "./MonthView.utils";
import MonthViewDay from "./MonthViewDay";
import MonthViewEvent from "./MonthViewEvent";
import MonthViewEventPreview from "./MonthViewEventPreview";
import type { MonthResizeActions } from "./useMonthResize";

import styles from "./MonthView.module.css";

export interface MonthViewWeekProps {
  days: CalendarDate[];
  /** Index of the week's first day in the month grid. */
  firstDayIndex: number;
  /** Ref for the cell of the day at an index in the month grid. */
  cellRef: (index: number) => (node: HTMLDivElement | null) => void;
  /** Bars to draw: with the resized event's new range while it changes. */
  layout: MonthWeekLayout<unknown, CalendarDate>;
  /**
   * The resized event's bars before the change. They stay mounted, hidden, while the
   * preview shows the new range: their edge handles the pointer until it is released.
   */
  sourceBars: MonthBar<unknown, CalendarDate>[];
  /** Lanes of bars that fit into the row; the "+N more" labels go below them. */
  lanes: number;
  resizingKey?: EventKey;
  resize: MonthResizeActions;
  /** The user's content of a day, from `renderDay`, in place of the bars. */
  renderDayContent?: (day: CalendarDate) => ReactNode;
  /** Reports a click on a day; without it the day cells are not buttons. */
  onDayClick?: (date: CalendarDate) => void;
}

/** The user's content of a day, under its number; nothing when the content is empty. */
function MonthViewDayContent({ children }: { children: ReactNode }) {
  if (children === null || children === undefined || children === false || children === "") return null;
  return <div className={styles.root__dayContent}>{children}</div>;
}

/** One week row: day cells, the bars of the events over them and "+N more" labels. */
export default function MonthViewWeek(props: MonthViewWeekProps) {
  const { days, firstDayIndex, cellRef, layout, sourceBars, lanes, resizingKey, resize, renderDayContent, onDayClick } =
    props;
  const weekRef = useRef<HTMLDivElement>(null);

  const { viewValue, eventRenderer, view, disabled } = useCalendarContext();
  const { format, getMonthDay, isSameMonth, isToday, toMillis } = useCalendarDateUtils();
  // a day's number opens the day, else its week
  const openDay = useOpenDay("month");
  const messages = useMessages();

  const isResizing = resizingKey !== undefined;
  const renderEvent = (bar: MonthBar<unknown, CalendarDate>) =>
    eventRenderer.current?.(bar.value, view, {
      isStart: bar.isStart,
      isEnd: bar.isEnd,
      allDay: bar.allDay,
      occurrence: bar.occurrence,
    });

  const renderBar = (bar: MonthBar<unknown, CalendarDate>, isResizeSource = false) => (
    <MonthViewEvent
      key={bar.key}
      eventData={bar}
      weekDays={days}
      weekRef={weekRef}
      resizable={!disabled}
      resize={resize}
      isResizeSource={isResizeSource}
      isAnyResizing={isResizing}
    >
      {renderEvent(bar)}
    </MonthViewEvent>
  );

  return (
    <div ref={weekRef} className={styles.root__week}>
      {days.map((day, column) => (
        <MonthViewDay
          key={toMillis(day)}
          elementRef={cellRef(firstDayIndex + column)}
          targetDate={day}
          onDayClick={onDayClick}
          data-day-index={firstDayIndex + column}
          data-is-outside={isSameMonth(day, viewValue) ? undefined : true}
          data-is-today={isToday(day) ? true : undefined}
          style={cssVariables({ "--ww-column": column + 1 })}
        >
          {/* in a cell that is a button itself (onDayClick), the number is plain text */}
          {openDay && !onDayClick ? (
            <button
              type="button"
              className={styles.root__dayNumber}
              aria-label={format(day, "dateLong")}
              onClick={() => openDay(day)}
            >
              {getMonthDay(day)}
            </button>
          ) : (
            <span className={styles.root__dayNumber}>{getMonthDay(day)}</span>
          )}
          {renderDayContent && <MonthViewDayContent>{renderDayContent(day)}</MonthViewDayContent>}
        </MonthViewDay>
      ))}
      {/*
        One list, so that a bar keeps its key among the same siblings when it becomes the
        hidden source of a resize: it stays mounted and its edge keeps the pointer.
      */}
      {[
        ...layout.bars.map((bar) =>
          bar.key === resizingKey ? (
            <MonthViewEventPreview key={`preview-${bar.key}`} bar={bar}>
              {renderEvent(bar)}
            </MonthViewEventPreview>
          ) : (
            renderBar(bar)
          )
        ),
        ...sourceBars.map((bar) => renderBar(bar, true)),
      ]}
      {days.map(
        (day, column) =>
          layout.hidden[column] > 0 && (
            <span
              key={`more-${toMillis(day)}`}
              className={styles.root__more}
              style={cssVariables({ "--ww-column": column + 1, "--ww-row": lanes + 2 })}
            >
              {messages.more(layout.hidden[column])}
            </span>
          )
      )}
    </div>
  );
}

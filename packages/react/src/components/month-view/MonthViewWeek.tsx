import { useRef } from "react";
import type { ReactNode } from "react";

import {
  EXTERNAL_DROP_KEY,
  MOVE_DROP_KEY,
  getChangedEventPreview,
  getEventPreview,
  isPastDay,
  type EventKey,
  type MonthBar,
  type MonthWeekLayout,
  type CalendarDate,
} from "@weekwise/core";

import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useCalendarContext } from "../../contexts/CalendarContext";
import useOpenDay from "../../hooks/useOpenDay";

import { createBarKeys, cssVariables } from "./MonthView.utils";
import MonthViewDay from "./MonthViewDay";
import type { MonthDropActions } from "./useMonthDrop";
import { hasContent } from "../../utils/content";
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
   * Bars of the event changed, where they were before the change. A resized event's stay
   * mounted, hidden, while the preview shows the new range: their edge handles the pointer
   * until it is released. A moved event's are drawn, dimmed, where the bars around the drop
   * left it no lane: it does not vanish from its place while the drag is shown elsewhere.
   */
  sourceBars: MonthBar<unknown, CalendarDate>[];
  /** Lanes of bars that fit into the row; the "+N more" labels go below them. */
  lanes: number;
  resizingKey?: EventKey;
  /** The event dragged: its bars keep their place, their ring active. */
  draggingKey?: EventKey;
  resize: MonthResizeActions;
  /** The user's content of a day, from `renderDay`, in place of the bars. */
  renderDayContent?: (day: CalendarDate) => ReactNode;
  /** Reports a click on a day; without it the day cells are not buttons. */
  onDayClick?: (date: CalendarDate) => void;
  /** Where a drag is over the days. */
  drop: MonthDropActions;
  /** Content of the bar of a drag from elsewhere (`EXTERNAL_DROP_KEY`), by `renderExternalDrop`. */
  renderExternal?: (bar: MonthBar<unknown, CalendarDate>) => ReactNode;
  /** The drag drawn where it would land (`EXTERNAL_DROP_KEY`, `MOVE_DROP_KEY`) cannot land there. */
  dropBlocked?: boolean;
}

/** The user's content of a day, under its number; nothing when the content is empty. */
function MonthViewDayContent({ children }: { children: ReactNode }) {
  if (!hasContent(children)) return null;
  return <div className={styles.root__dayContent}>{children}</div>;
}

/** One week row: day cells, the bars of the events over them and "+N more" labels. */
export default function MonthViewWeek(props: MonthViewWeekProps) {
  const {
    days,
    firstDayIndex,
    cellRef,
    layout,
    sourceBars,
    lanes,
    resizingKey,
    draggingKey,
    resize,
    renderDayContent,
    onDayClick,
    drop,
    renderExternal,
    dropBlocked = false,
  } = props;
  const weekRef = useRef<HTMLDivElement>(null);

  const {
    viewValue,
    eventRenderer,
    eventClassName,
    view,
    disabled,
    eventMap,
    getIsDayDisabled,
    preventOutBoundsChanges,
  } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const { format, getMonthDay, isSameMonth, isToday, toMillis } = dateUtils;
  // a day's number opens the day, else its week
  const openDay = useOpenDay("month");
  const messages = useMessages();

  const isResizing = resizingKey !== undefined;
  const renderEvent = (
    bar: MonthBar<unknown, CalendarDate>,
    // resized: where it would be
    preview = getChangedEventPreview(dateUtils, bar, eventMap.get(bar.key))
  ) =>
    eventRenderer.current?.(bar.value, view, {
      isStart: bar.isStart,
      isEnd: bar.isEnd,
      allDay: bar.allDay,
      occurrence: bar.occurrence,
      preview,
    });

  const barKey = createBarKeys();
  const renderBar = (bar: MonthBar<unknown, CalendarDate>, isResizeSource = false) => (
    <MonthViewEvent
      key={barKey(bar.key, bar.column)}
      eventData={bar}
      firstDayIndex={firstDayIndex}
      weekDays={days}
      weekRef={weekRef}
      resizable={!disabled}
      resize={resize}
      isResizeSource={isResizeSource}
      isAnyResizing={isResizing}
      isDragging={bar.key === draggingKey}
      className={eventClassName.current?.(bar.value)}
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
          drop={drop}
          data-day-index={firstDayIndex + column}
          data-is-outside={isSameMonth(day, viewValue) ? undefined : true}
          data-is-today={isToday(day) ? true : undefined}
          // takes no event: hatched
          data-is-disabled={getIsDayDisabled?.(day) ? true : undefined}
          data-is-past={preventOutBoundsChanges && isPastDay(dateUtils, day) ? true : undefined}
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
          bar.key === EXTERNAL_DROP_KEY ? (
            <MonthViewEventPreview key="external" bar={bar} blocked={dropBlocked}>
              {renderExternal?.(bar)}
            </MonthViewEventPreview>
          ) : bar.key === MOVE_DROP_KEY ? (
            // the calendar's own event where it would move, with the time it would have there
            <MonthViewEventPreview
              key="move"
              bar={bar}
              blocked={dropBlocked}
              className={eventClassName.current?.(bar.value)}
            >
              {renderEvent(bar, getEventPreview(dateUtils, bar))}
            </MonthViewEventPreview>
          ) : bar.key === resizingKey ? (
            <MonthViewEventPreview
              key={barKey(`preview-${bar.key}`, bar.column)}
              bar={bar}
              className={eventClassName.current?.(bar.value)}
            >
              {renderEvent(bar)}
            </MonthViewEventPreview>
          ) : (
            renderBar(bar)
          )
        ),
        ...sourceBars.map((bar) => renderBar(bar, bar.key === resizingKey)),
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

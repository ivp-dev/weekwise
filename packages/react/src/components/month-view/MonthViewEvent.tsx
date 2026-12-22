import type { CalendarDate } from "@weekwise/core";
import { useEffect, useRef } from "react";
import type { HTMLAttributes, PointerEvent, RefObject } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { useEventCallback, useMove } from "../../hooks";
import useEventShortcuts from "../../hooks/useEventShortcuts";
import { cx, EVENT_SLOT_ATTRIBUTE, getMonthSlot, type MonthBar } from "@weekwise/core";

import type { EventData } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils } from "../../date-localization";

import { cssVariables } from "./MonthView.utils";
import type { MonthResizeActions, MonthResizeEdge } from "./useMonthResize";

import styles from "./MonthView.module.css";

export type MonthViewEventProps = HTMLAttributes<HTMLDivElement> & {
  /** The event's bar in this week: its days and lane. */
  eventData: MonthBar<unknown, CalendarDate>;
  /** Index of the week's first day in the month grid. */
  firstDayIndex: number;
  /** The days of the week row the bar is in. */
  weekDays: CalendarDate[];
  /** The week row the bar lies in: where it is grabbed picks the day the drag moves. */
  weekRef: RefObject<HTMLDivElement | null>;
  /** Whether the bar's edges stretch the event into other days. */
  resizable?: boolean;
  /** Resizing by the bar's edges, run by the view. */
  resize?: MonthResizeActions;
  /** The bar before the resize: hidden while the view shows the new range. */
  isResizeSource?: boolean;
  /** Some event is being resized: no bar is draggable meanwhile. */
  isAnyResizing?: boolean;
  /** The event is dragged, by this bar or another of its bars: its ring is active. */
  isDragging?: boolean;
  /** Another event is being resized or moved: that one stands out. */
  isDimmed?: boolean;
};

/**
 * What a month event carries while dragged: the event and the day it was grabbed by.
 * Dragged items travel as JSON, so dates are timestamps: not every date type survives JSON.
 */
export interface MonthViewDragItem extends Omit<EventData<unknown, CalendarDate>, "date"> {
  /** Time stamp of the event's start. */
  date: number;
  /** Time stamp of the day cell the event was grabbed in. */
  day?: number;
}

export default function MonthViewEvent(props: MonthViewEventProps) {
  const {
    eventData,
    firstDayIndex,
    weekDays,
    weekRef,
    resizable = false,
    resize,
    isResizeSource = false,
    isAnyResizing = false,
    isDragging = false,
    isDimmed = false,
    children,
    ...rootProps
  } = props;
  const shortcuts = useEventShortcuts(eventData.key);

  const { disabled, eventDragItems, focusedEventKey } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  const rootRef = useRef<HTMLDivElement | null>(null);
  // the day under the pointer when the bar was pressed: a multi-day event moves by the
  // days it is dragged, by whichever of its days it was grabbed
  const grabbedDayRef = useRef<CalendarDate | null>(null);

  const { attributes, register } = useDragAndDrop(({ registerDragSource, draggable }) => ({
    attributes: draggable.attributes,
    register: registerDragSource,
  }));

  const getDragItems = useEventCallback(() => {
    const day = grabbedDayRef.current ?? weekDays[eventData.column];
    const item: MonthViewDragItem = {
      ...eventData,
      date: dateUtils.toMillis(eventData.date),
      day: day && dateUtils.toMillis(day),
    };
    return eventDragItems(eventData.key, JSON.stringify(item));
  });

  useEffect(() => {
    if (!rootRef.current || disabled) {
      return undefined;
    }

    return register(rootRef.current, {
      getItems: getDragItems,
      getAllowedDropOperations() {
        return ["move"];
      },
    });
  }, [disabled, getDragItems, register]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const week = weekRef.current;
    if (!week) return;
    const rect = week.getBoundingClientRect();
    const column = Math.floor(((e.clientX - rect.left) / rect.width) * weekDays.length);
    const clamped = Math.min(Math.max(column, eventData.column), eventData.column + eventData.span - 1);
    grabbedDayRef.current = weekDays[clamped] ?? null;
  };

  const resizeListeners = (edge: MonthResizeEdge) => ({
    onMoveStart: () => {
      resize?.start(eventData.key, edge, eventData.lane);
      return true;
    },
    onMove: (e: { clientX: number; clientY: number }) => resize?.move(e.clientX, e.clientY),
    onMoveEnd: () => resize?.end(),
    onMoveCancel: () => resize?.end(false),
  });
  const { listeners: resizeStartListeners } = useMove(resizeListeners("start"));
  const { listeners: resizeEndListeners } = useMove(resizeListeners("end"));

  const multiDay = eventData.span > 1 || !eventData.isStart || !eventData.isEnd;
  const style = cssVariables(
    { "--ww-column": eventData.column + 1, "--ww-span": eventData.span, "--ww-row": eventData.lane + 2 },
    rootProps.style
  );

  return (
    <div
      {...rootProps}
      {...(isAnyResizing ? null : attributes)}
      ref={rootRef}
      style={style}
      data-key={String(eventData.key)}
      data-focused={focusedEventKey === String(eventData.key) ? "" : undefined}
      data-continues-before={eventData.isStart ? undefined : ""}
      data-continues-after={eventData.isEnd ? undefined : ""}
      // hidden while the view shows the new range
      {...(isResizeSource ? null : { [EVENT_SLOT_ATTRIBUTE]: getMonthSlot(firstDayIndex, eventData, weekDays.length) })}
      data-all-day={eventData.allDay ? "" : undefined}
      onPointerDown={handlePointerDown}
      role="button"
      tabIndex={0}
      onDoubleClick={shortcuts.onDoubleClick}
      onKeyDown={shortcuts.onKeyDown}
      className={cx(rootProps.className, styles.root__event, {
        [styles.root__event_span]: multiDay && !eventData.allDay,
        [styles.root__event_allDay]: eventData.allDay,
        [styles.root__event_continuesBefore]: !eventData.isStart,
        [styles.root__event_continuesAfter]: !eventData.isEnd,
        [styles.root__event_isDragging]: isDragging,
        [styles.root__event_isResizeSource]: isResizeSource,
        [styles.root__event_isDimmed]: isDimmed,
        [styles.root__event_isDisabled]: disabled,
      })}
    >
      {children}
      {resizable && eventData.isStart && (
        <div
          {...resizeStartListeners}
          data-edge="start"
          className={cx(styles.root__resize, styles.root__resizeStart)}
        />
      )}
      {resizable && eventData.isEnd && (
        <div {...resizeEndListeners} data-edge="end" className={cx(styles.root__resize, styles.root__resizeEnd)} />
      )}
    </div>
  );
}

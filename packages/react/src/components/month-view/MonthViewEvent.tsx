import type { CalendarDate } from "@weekwise/core";
import { useEffect, useRef } from "react";
import type { HTMLAttributes, PointerEvent, RefObject } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { useEventCallback, useMove } from "../../hooks";
import type { MoveTransform } from "../../hooks/useMoveTransform";
import useMoveTransform from "../../hooks/useMoveTransform";
import useRect from "../../hooks/useRect";
import { cx, MONTH_WEEK_GEOMETRY, type MonthBar } from "@weekwise/core";

import type { EventData } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils } from "../../date-localization";
import { useCalendarViewportContext } from "../../contexts/CalendarViewportContext";

import { cssVariables } from "./MonthView.utils";
import type { MonthResizeActions, MonthResizeEdge } from "./useMonthResize";

import styles from "./MonthView.module.css";

/** Horizontal margin of a bar in its day (`.root__event`). */
const BAR_INSET = 6;

export type MonthViewEventProps = HTMLAttributes<HTMLDivElement> & {
  /** The event's bar in this week: its days and lane. */
  eventData: MonthBar<unknown, CalendarDate>;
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
    weekDays,
    weekRef,
    resizable = false,
    resize,
    isResizeSource = false,
    isAnyResizing = false,
    children,
    ...rootProps
  } = props;

  const { disabled, eventDragItems } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const { viewportRef } = useCalendarViewportContext();

  const rootRef = useRef<HTMLDivElement | null>(null);
  // the day under the pointer when the bar was pressed: a multi-day event moves by the
  // days it is dragged, by whichever of its days it was grabbed
  const grabbedDayRef = useRef<CalendarDate | null>(null);

  const { attributes, isDragging, overElement, register, setOverlayTransform } = useDragAndDrop(
    ({ registerDragSource, draggable, droppable, setTransform, isActive }) => {
      const isDragging = isActive(rootRef.current);
      const [overElement] = isDragging ? ([...droppable.dropTargets].pop() ?? [null]) : [null];

      return {
        attributes: draggable.attributes,
        isDragging,
        overElement,
        register: registerDragSource,
        setOverlayTransform: setTransform,
      };
    }
  );

  const overDayRect = useRect(isDragging ? overElement : null);

  const [{ transform, context }, actions] = useMoveTransform({
    autoScrollEnabled: false,
    activeNode: () => rootRef.current,
    containerNode: () => viewportRef.current,
    modifiers: [
      function overlayTransformModifier({ activeNodeRect, containerNodeRect, transform, translate, initialTranslate }) {
        if (!containerNodeRect || !activeNodeRect || !overDayRect) {
          return transform;
        }

        transform.x = translate.x + initialTranslate.x - containerNodeRect.left;
        transform.y = translate.y + initialTranslate.y - containerNodeRect.top;

        // in the target day, inset like a bar; vertically it follows the pointer, kept
        // inside the day below its number, so it moves into other weeks too
        transform.left = overDayRect.left - containerNodeRect.left + BAR_INSET;
        transform.width = overDayRect.width - 2 * BAR_INSET;
        transform.height = activeNodeRect.height;
        const top = activeNodeRect.top + translate.y;
        const minTop = overDayRect.top + MONTH_WEEK_GEOMETRY.header;
        const maxTop = overDayRect.top + overDayRect.height - activeNodeRect.height;
        transform.top = Math.max(minTop, Math.min(top, maxTop)) - containerNodeRect.top;

        return transform;
      },
    ],
  });

  // Away from every day the overlay keeps its last place: the transform has no day to fit in.
  const syncTransform = useEventCallback((transform: MoveTransform) => {
    if (context === "overlay" && overElement) {
      setOverlayTransform(transform);
    }
  });

  useEffect(() => {
    syncTransform(transform);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [syncTransform, ...Object.values(transform)]);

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
      return;
    }

    return register(rootRef.current, {
      getItems: getDragItems,
      onDragStart(e) {
        actions.start({ x: e.x, y: e.y }, "overlay");
      },
      onDragMove(e) {
        actions.move({ x: e.x, y: e.y });
      },
      onDragEnd(e) {
        actions.stop({ x: e.x, y: e.y });
      },
      getAllowedDropOperations() {
        return ["move"];
      },
    });
  }, [actions, disabled, getDragItems, register]);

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
      resize?.start(eventData.key, edge);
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
      data-continues-before={eventData.isStart ? undefined : ""}
      data-continues-after={eventData.isEnd ? undefined : ""}
      data-all-day={eventData.allDay ? "" : undefined}
      onPointerDown={handlePointerDown}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cx(rootProps.className, styles.root__event, {
        [styles.root__event_span]: multiDay && !eventData.allDay,
        [styles.root__event_allDay]: eventData.allDay,
        [styles.root__event_continuesBefore]: !eventData.isStart,
        [styles.root__event_continuesAfter]: !eventData.isEnd,
        [styles.root__event_isDragging]: isDragging,
        [styles.root__event_isResizeSource]: isResizeSource,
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

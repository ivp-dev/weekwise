import { useEffect, useRef } from "react";
import type { MouseEvent, PointerEvent, ReactNode } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import {
  cx,
  EVENT_SLOT_ATTRIBUTE,
  getAllDaySlot,
  getResourceAttribute,
  type CalendarDate,
  type MonthBar,
} from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useDayWeekViewContext } from "../../contexts/DayWeekViewContext";
import { useCalendarDateUtils } from "../../date-localization";
import { useEventCallback, useMove } from "../../hooks";
import useMoveTransform, { type MoveTransform } from "../../hooks/useMoveTransform";
import useEventShortcuts from "../../hooks/useEventShortcuts";
import useRect from "../../hooks/useRect";
import type { MonthResizeActions, MonthResizeEdge } from "../month-view/useMonthResize";

import type { DayWeekDragItem, DayWeekViewDropTargetData } from "./DayWeekView";
import styles from "./DayWeekView.module.css";

/** What an all-day event carries while dragged: the event and the day it was grabbed by. */
export type AllDayDragItem = DayWeekDragItem & {
  /** Time stamp of the day the bar was grabbed by: the event moves by the days it is dragged. */
  day: number;
};

export type AllDayEventProps = {
  bar: MonthBar<unknown, CalendarDate>;
  /** Stretching the event by its edges, run by the row. */
  resize: MonthResizeActions;
  /** Some event is being resized: no bar is draggable meanwhile. */
  isAnyResizing: boolean;
  /** This one is. */
  isResizing: boolean;
  /** Another event is being resized or moved: that one stands out. */
  isDimmed: boolean;
  /** Drawn where a dragged event would go, not the event itself. */
  isPreview?: boolean;
  /** The page's classes for the event. */
  className?: string;
  children: ReactNode;
};

/**
 * A bar of the row of all-day events. It is dragged along the row to other days, by its edges
 * into other days, or onto the timeline, where it becomes an hour from the row it is dropped on.
 */
export default function AllDayEvent(props: AllDayEventProps) {
  const { bar, resize, isAnyResizing, isResizing, isDimmed, isPreview = false, className, children } = props;
  const { columns } = useCalendarContext();
  const resource = columns[bar.column]?.resource;
  const shortcuts = useEventShortcuts(bar.key, resource);

  const { disabled, timeStep, preventOutBoundsChanges, eventDragItems, focusedEventKey } = useCalendarContext();
  const { viewportRef, pxPerMinute, getTimeFrame } = useDayWeekViewContext();
  const dateUtils = useCalendarDateUtils();
  const stepPx = timeStep * pxPerMinute;

  const rootRef = useRef<HTMLDivElement | null>(null);
  // the day under the pointer when the bar was pressed: the event moves by the days it is
  // dragged, by whichever of its days it was grabbed
  const grabbedDayRef = useRef<CalendarDate | null>(null);

  const { attributes, isDragging, overElement, overData, register, setOverlayTransform } = useDragAndDrop(
    ({ registerDragSource, draggable, droppable, setTransform, isActive }) => {
      const isDragging = isActive(rootRef.current);
      const [overElement, overData] = isDragging ? ([...droppable.dropTargets].pop() ?? [null, null]) : [null, null];
      return {
        attributes: draggable.attributes,
        isDragging,
        overElement,
        overData: overData as DayWeekViewDropTargetData | null,
        register: registerDragSource,
        setOverlayTransform: setTransform,
      };
    }
  );

  // over a day of the timeline the event is drawn there as an hour, where it would become one
  const overTimeline = isDragging && overData !== null && !overData.allDay;
  const overDayRect = useRect(overTimeline ? overElement : null);

  const [{ transform, context }, actions] = useMoveTransform({
    autoScrollEnabled: overTimeline,
    activeNode: () => rootRef.current,
    containerNode: () => viewportRef.current,
    modifiers: [
      function hourOnTimelineModifier({ containerNodeRect, transform, translate, initialTranslate }) {
        if (!containerNodeRect || !overDayRect || !overData) {
          return transform;
        }

        // the pointer in the timeline, scrolled since the drag began included
        const pointerY = translate.y + initialTranslate.y - containerNodeRect.top;
        transform.x = translate.x + initialTranslate.x - containerNodeRect.left;
        transform.y = pointerY;
        transform.left = overDayRect.left - containerNodeRect.left;
        transform.width = overDayRect.width;
        transform.height = Math.max(60 * pxPerMinute, stepPx);

        // the row under the pointer, kept inside the day and its time frame
        const [min, max] = preventOutBoundsChanges
          ? getTimeFrame(overData.date).map((x) => Math.ceil(x / timeStep) * stepPx)
          : [0, containerNodeRect.height];
        const top = Math.floor(pointerY / stepPx) * stepPx;
        transform.top = Math.max(min, Math.min(top, max - transform.height));

        return transform;
      },
    ],
  });

  // Away from the timeline the row shows where the event goes: the overlay keeps its last place.
  const syncTransform = useEventCallback((transform: MoveTransform) => {
    if (context === "overlay" && overTimeline) {
      setOverlayTransform(transform);
    }
  });

  useEffect(() => {
    syncTransform(transform);
  }, [syncTransform, transform]);

  const getDragItems = useEventCallback(() => {
    const day = grabbedDayRef.current ?? columns[bar.column]?.date ?? bar.date;
    const item: AllDayDragItem = {
      key: bar.key,
      value: bar.value,
      start: bar.start,
      duration: bar.duration,
      allDay: true,
      isStart: bar.isStart,
      isEnd: bar.isEnd,
      date: dateUtils.toMillis(bar.date),
      day: dateUtils.toMillis(day),
      resource,
    };
    return eventDragItems(bar.key, JSON.stringify(item));
  });

  useEffect(() => {
    if (!rootRef.current || disabled || isPreview) {
      return undefined;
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
  }, [actions, disabled, getDragItems, isPreview, register]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // a press on a bar is no new event drawn along the row
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const offset = Math.floor(((e.clientX - rect.left) / rect.width) * bar.span);
    grabbedDayRef.current = columns[bar.column + Math.min(Math.max(offset, 0), bar.span - 1)]?.date ?? null;
  };

  const resizeListeners = (edge: MonthResizeEdge) => ({
    onMoveStart: () => {
      resize.start(bar.key, edge, bar.lane);
      return true;
    },
    onMove: (e: { clientX: number; clientY: number }) => resize.move(e.clientX, e.clientY),
    onMoveEnd: () => resize.end(),
    onMoveCancel: () => resize.end(false),
  });
  const { listeners: resizeStartListeners } = useMove(resizeListeners("start"));
  const { listeners: resizeEndListeners } = useMove(resizeListeners("end"));

  const resizable = !disabled && !isPreview;

  return (
    <div
      {...(isAnyResizing || isPreview ? null : attributes)}
      ref={rootRef}
      className={cx(className, styles.root__allDayEvent, {
        [styles.root__allDayEvent_continuesBefore]: !bar.isStart,
        [styles.root__allDayEvent_continuesAfter]: !bar.isEnd,
        [styles.root__allDayEvent_isDragging]: isDragging && overTimeline,
        [styles.root__allDayEvent_isResizing]: isResizing,
        [styles.root__allDayEvent_isDimmed]: isDimmed,
        [styles.root__allDayEvent_isPreview]: isPreview,
        [styles.root__allDayEvent_isDisabled]: disabled,
      })}
      style={{ gridColumn: `${bar.column + 2} / span ${bar.span}`, gridRow: bar.lane + 1 }}
      data-key={String(bar.key)}
      data-resource={getResourceAttribute(resource)}
      data-focused={focusedEventKey === String(bar.key) ? "" : undefined}
      data-continues-before={bar.isStart ? undefined : ""}
      data-continues-after={bar.isEnd ? undefined : ""}
      onPointerDown={handlePointerDown}
      // a preview stands for no event yet: nothing to open or delete
      {...(isPreview
        ? { onDoubleClick: (e: MouseEvent) => e.stopPropagation() }
        : { role: "button", tabIndex: 0, [EVENT_SLOT_ATTRIBUTE]: getAllDaySlot(bar), ...shortcuts })}
    >
      {children}
      {resizable && bar.isStart && (
        <div
          {...resizeStartListeners}
          data-edge="start"
          className={cx(styles.root__allDayResize, styles.root__allDayResizeStart)}
        />
      )}
      {resizable && bar.isEnd && (
        <div
          {...resizeEndListeners}
          data-edge="end"
          className={cx(styles.root__allDayResize, styles.root__allDayResizeEnd)}
        />
      )}
    </div>
  );
}

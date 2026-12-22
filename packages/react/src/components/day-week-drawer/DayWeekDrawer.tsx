import { useEffect, useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useCalendarDateUtils } from "../../date-localization";
import { useEventCallback, useMergedRefs, useMove, useToday } from "../../hooks";
import { pickDropOperation, type Coordinates, type IDragTypes } from "@weekwise/dnd";
import { useDragAndDrop } from "@weekwise/dnd/react";

import type { CalendarDate } from "@weekwise/core";
import { useCalendarContext } from "../../contexts/CalendarContext";
import DayWeekDrawerContext from "../../contexts/DayWeekDrawerContext";
import { useDayWeekViewContext } from "../../contexts/DayWeekViewContext";
import useMoveTransform from "../../hooks/useMoveTransform";
import useTimeOffset from "../../hooks/useTimeOffset";
import Portal from "../../portal";
import {
  boundingResizableContainerModifier,
  cx,
  getClientRect,
  Rect,
  formatNowOffset,
  getColumnEventResources,
  getTimeStepEqualizerModifier,
  moveEventResource,
  TOUCH_HOLD_DELAY,
} from "@weekwise/core";

import PointerPopover from "../pointer-popover";
import type { DayWeekDragItem, DayWeekViewDropTargetData } from "../day-week-view";
import type { CSSVarStyle } from "../../utils/css";
import { textItemsOf } from "../../utils/drag";

import styles from "./DayWeekDrawer.module.css";

export type DayWeekDrawerProps = HTMLAttributes<HTMLDivElement> & {
  /**
   * Associated to the drawer date
   */
  targetDate: CalendarDate;
  /** Index of its column in the timeline. */
  column: number;
};

export default function DayWeekDrawer(props: DayWeekDrawerProps) {
  const { targetDate, column, children, ...rootProps } = props;

  const {
    onEventChange,
    onEventCreate,
    getIsDayDisabled,
    pointerPreviewRenderer,
    eventMap,
    eventDragType,
    acceptsExternalDrop,
    columns,
    ...options
  } = useCalendarContext();
  const { viewportRef, getTimeFrame, pxPerMinute, timelineDrop, externalParts } = useDayWeekViewContext();
  const { hideMinMaxTime, preventOutBoundsChanges, timeStep, hourMin, disabled } = options;
  const resource = columns[column]?.resource;
  const dateUtils = useCalendarDateUtils();
  const { isBefore, isToday } = dateUtils;
  // Transforms are in pixels and an hour row is shorter than 60px in a compact calendar:
  // snap to a time step on screen, read pixels as minutes only for times.
  const stepPx = timeStep * pxPerMinute;
  const toMinutes = (px: number) => toTimelineMinutes(px, pxPerMinute, timeStep);
  const getTimeFramePx = (date: CalendarDate) => getTimeFrame(date).map((x) => x * pxPerMinute) as [number, number];

  const rootRef = useRef<HTMLDivElement>(null);

  const { register, getTransform } = useDragAndDrop(({ registerDropTarget, getTransform }) => ({
    register: registerDropTarget,
    getTransform: getTransform,
  }));

  const today = useToday();
  const todayOrPast = useMemo(() => {
    const isTodayFlag = isToday(targetDate);

    return {
      isToday: isTodayFlag,
      isPast: isBefore(targetDate) && !isTodayFlag,
    };
    // `today` re-evaluates the flags when the date rolls over at midnight
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies
  }, [isBefore, isToday, targetDate, today]);

  const [{ isActive, transform }, actions, { scrollAdjustmentActiveNodeRect: resizingActiveNodeRect }] =
    useMoveTransform({
      // read on the renders after mount, when a press can start a move
      // oxlint-disable-next-line react/refs
      activeNode: rootRef.current,
      // the drawer fills its day column
      // oxlint-disable-next-line react/refs
      containerNode: rootRef.current,
      modifiers: [
        // here activeNodeRect is used as containerRect
        function resizeSpotlightModifier({ activeNodeRect, initialTranslate, translate, transform }) {
          if (!activeNodeRect) {
            return transform;
          }

          const offsetY = initialTranslate.y - activeNodeRect.top;
          transform.x = transform.left + initialTranslate.x;
          transform.y = transform.top + initialTranslate.y;
          transform.top = Math.floor(offsetY / stepPx) * stepPx;
          transform.height = stepPx;
          transform.left = 0;
          transform.width = activeNodeRect.width;

          let compensation: number;
          if (translate.y > 0) {
            compensation = stepPx - (offsetY % stepPx);
            transform.height = Math.ceil((transform.height + translate.y - compensation) / stepPx) * stepPx;
          } else {
            compensation = offsetY % stepPx;
            transform.height = Math.ceil((transform.height - translate.y - compensation) / stepPx) * stepPx;
            transform.top -= transform.height - stepPx;
          }

          transform.height = Math.max(transform.height, stepPx);

          return transform;
        },
        function resizeContainerModifier({ transform }) {
          if (!preventOutBoundsChanges) {
            return transform;
          }

          const [bottomEdge, topEdge] = getTimeFrame(targetDate).map((x) => Math.ceil(x / timeStep) * stepPx);

          // restrict top
          if (transform.top < bottomEdge) {
            transform.height = Math.max(transform.height - (bottomEdge - transform.top), stepPx);
            transform.top = bottomEdge;
          }

          // restrict bottom
          if (transform.height + transform.top >= topEdge) {
            transform.height = Math.max(topEdge - transform.top, stepPx);
          }

          return transform;
        },
        boundingResizableContainerModifier,
        getTimeStepEqualizerModifier(stepPx),
      ],
    });

  const [timeOffset, offLimits] = useTimeOffset(todayOrPast.isToday);

  // A drag from elsewhere over the day: the view places it from the point under the pointer (see
  // useTimelineDrop) and every day it reaches draws its part; so does an event of the calendar
  // across midnight moved over it. The day's rect is measured once per drag and follows the scroll.
  const dropRectRef = useRef<Rect | null>(null);
  /** Timeline minutes at the pointer in this day. */
  const minuteAt = (point: Coordinates) => {
    const element = rootRef.current;
    if (!element) return null;
    dropRectRef.current ??= new Rect(getClientRect(element), element);
    const { top, height } = dropRectRef.current;
    return Math.min(Math.max(point.y - top, 0), height) / pxPerMinute;
  };
  const showExternal = useEventCallback((point: Coordinates, types: IDragTypes) => {
    const minute = minuteAt(point);
    return minute !== null && timelineDrop.showExternal(column, point, minute, types);
  });
  // an event within one day, drawn under the pointer: whether all of it is in the time frame, from
  // the pointer itself (the overlay is placed after the move)
  const fitsUnderPointer = useEventCallback((point: Coordinates) => {
    const minute = minuteAt(point);
    return minute === null ? undefined : timelineDrop.fitsUnderPointer(column, minute);
  });
  const showMove = useEventCallback((point: Coordinates) => {
    const minute = minuteAt(point);
    return minute === null ? undefined : timelineDrop.showMove(column, point, minute);
  });
  const clearDrop = useEventCallback(() => {
    dropRectRef.current = null;
    timelineDrop.hide(column);
  });

  useEffect(() => {
    const dropTargetElement = rootRef.current;

    if (!dropTargetElement) {
      return undefined;
    }

    /**
     * Whether the event drawn at `transform` lies in the day's time frame, all of it: by the
     * minutes it would be dropped at, as measured pixels may be off by a fraction.
     */
    const fitsTimeFrame = (transform: { top: number; height: number }) => {
      const [frameTop, frameBottom] = getTimeFrame(targetDate);
      const top = toTimelineMinutes(transform.top, pxPerMinute, timeStep);
      return top >= frameTop && top + toTimelineMinutes(transform.height, pxPerMinute, timeStep) <= frameBottom;
    };

    const dropTargetData: DayWeekViewDropTargetData = { date: targetDate, allDay: false, column };
    return register(dropTargetElement, {
      data: dropTargetData,
      onDrop: async (e) => {
        dropRectRef.current = null;
        // a drop from elsewhere, or an event across midnight: where the view showed it
        if (timelineDrop.drop(column, e.items)) {
          actions.stop({ x: e.x, y: e.y });
          return;
        }
        const own = textItemsOf(e.items, eventDragType);
        if (own.length === 0) return;
        const [eventData] = await Promise.all(
          own.map(async (item) => JSON.parse(await item.getText(eventDragType)) as DayWeekDragItem)
        );

        const transform = getTransform();
        // the operation was resolved on the move before: the place drawn now decides
        if (preventOutBoundsChanges && !fitsTimeFrame(transform)) {
          actions.stop({ x: e.x, y: e.y });
          return;
        }
        const top = toTimelineMinutes(transform.top, pxPerMinute, timeStep);
        const height = toTimelineMinutes(transform.height, pxPerMinute, timeStep);
        const offset = hideMinMaxTime ? hourMin * 60 : 0;
        const event = eventMap.get(eventData.key);
        // to another resource's column: that one in place of the one it was taken from
        const moved = moveEventResource(event?.resources, eventData.resource, resource);
        const resources = moved && { resources: moved };

        // An all-day event dropped on the timeline: an event at the row it was dropped on.
        if (event?.allDay) {
          onEventChange(eventData.key, targetDate, {
            from: offset + top,
            duration: height,
            allDay: false,
            ...resources,
          });
          actions.stop({ x: e.x, y: e.y });
          return;
        }

        if (hideMinMaxTime) {
          onEventChange(eventData.key, targetDate, {
            from: top + hourMin * 60,
            duration: height,
            ...resources,
          });
        } else {
          onEventChange(eventData.key, targetDate, {
            from: top,
            duration: height,
            ...resources,
          });
        }

        actions.stop({ x: e.x, y: e.y });
      },
      onDropExit: clearDrop,
      getDropOperationForPoint: (types, allowedOperations, point) => {
        if (acceptsExternalDrop(types)) {
          return showExternal(point, types) ? pickDropOperation(allowedOperations, "copy") : "cancel";
        }
        if (disabled || !types.has(eventDragType)) return "cancel";

        // an event across midnight keeps its days, wherever its grabbed point is
        const moving = showMove(point);
        if (moving !== undefined) return moving ? allowedOperations[0] : "cancel";

        if (getIsDayDisabled && getIsDayDisabled(targetDate)) {
          return "cancel";
        }

        const { isPast, isToday } = todayOrPast;

        if (preventOutBoundsChanges) {
          if (!isToday && isPast) {
            return "cancel";
          }

          // the overlay is under the pointer: the event goes where it is drawn, if all of it fits
          if (!(fitsUnderPointer(point) ?? fitsTimeFrame(getTransform()))) return "cancel";
        }

        return allowedOperations[0];
      },
    });
  }, [
    acceptsExternalDrop,
    actions,
    clearDrop,
    column,
    disabled,
    eventDragType,
    eventMap,
    getIsDayDisabled,
    getTimeFrame,
    fitsUnderPointer,
    getTransform,
    hideMinMaxTime,
    hourMin,
    onEventChange,
    preventOutBoundsChanges,
    pxPerMinute,
    register,
    resource,
    showExternal,
    showMove,
    targetDate,
    timelineDrop,
    timeStep,
    todayOrPast,
  ]);

  const { listeners: moveListeners, ref: moveRef } = useMove({
    distance: Math.max(Math.min(5, timeStep), 1),
    // a finger scrolls the calendar: a long press creates an event, as in mobile calendars
    touchDelay: TOUCH_HOLD_DELAY,
    onMoveStart: (e) => {
      if (disabled || getIsDayDisabled?.(targetDate)) {
        return false;
      }

      if (preventOutBoundsChanges) {
        const { isToday, isPast } = todayOrPast;

        if (isPast && !isToday) {
          return false;
        }
      }

      actions.start({ x: e.clientX, y: e.clientY });

      // a long press has started: show the slot under the finger before it moves
      if (e.pointerType === "touch") {
        actions.move({ x: e.clientX, y: e.clientY });
      }
      return true;
    },
    onMove: (e) => {
      if (isActive) {
        actions.move({ x: e.clientX, y: e.clientY });
        return;
      }

      if (!resizingActiveNodeRect) {
        return;
      }

      if (preventOutBoundsChanges) {
        const [bottomEdge, topEdge] = getTimeFramePx(targetDate);
        const currentTop = e.clientY - resizingActiveNodeRect.top;

        if (currentTop < bottomEdge || currentTop > topEdge) {
          actions.stop({ x: e.clientX, y: e.clientY });
          return;
        }
      }

      if (!isActive) {
        actions.move({ x: e.clientX, y: e.clientY });
      }
    },
    onMoveEnd: (e) => {
      actions.stop({ x: e.clientX, y: e.clientY });

      if (!isActive) {
        return;
      }

      const resources = getColumnEventResources(resource);
      onEventCreate(targetDate, {
        from: toMinutes(transform.top) + (hideMinMaxTime ? hourMin * 60 : 0),
        duration: toMinutes(transform.height),
        ...(resources && { resources }),
      });
    },
    // Escape: no new event
    onMoveCancel: () => actions.stop({ x: 0, y: 0 }),
  });

  const drawerContextValue = useMemo(() => ({ drawerRef: rootRef }), []);

  const handleRootRef = useMergedRefs<HTMLDivElement>(rootRef, moveRef);

  const timeOffsetTitle = formatNowOffset(dateUtils, timeOffset, { hourMin, hideMinMaxTime });

  // one line across the timeline: with resources, a day has several columns
  const isNowLineHere = columns.findIndex(({ dayIndex }) => dayIndex === columns[column]?.dayIndex) === column;

  const renderPreview = () => {
    return pointerPreviewRenderer.current?.(targetDate, toMinutes(transform.top), toMinutes(transform.height));
  };

  return (
    <div
      {...rootProps}
      {...moveListeners}
      ref={handleRootRef}
      className={cx(rootProps.className, styles.root, {
        [styles.root_timeLimit]: preventOutBoundsChanges,
        [styles.root_isDisabled]: getIsDayDisabled?.(targetDate) ?? false,
        [styles.root_isToday]: todayOrPast.isToday,
        [styles.root_isPast]: todayOrPast.isPast,
        [styles.root_offLimits]: offLimits,
      })}
      style={
        {
          ...rootProps.style,
          // minutes on the timeline, in pixels: an hour row is shorter in a compact calendar
          ["--offset"]: timeOffset * pxPerMinute,
        } as CSSVarStyle
      }
    >
      {isNowLineHere && todayOrPast.isToday && !offLimits && (
        // the viewport is mounted before its days; Portal renders after hydration only
        // oxlint-disable-next-line react/refs
        <Portal container={viewportRef.current}>
          <span
            tabIndex={-1}
            className={styles.root__timeLine}
            data-now={timeOffsetTitle}
            style={{ ["--offset"]: timeOffset * pxPerMinute } as CSSVarStyle}
          />
        </Portal>
      )}
      <div className={styles.root__container}>
        <DayWeekDrawerContext.Provider value={drawerContextValue}>{children}</DayWeekDrawerContext.Provider>
      </div>
      {externalParts
        .filter((part) => part.column === column)
        .map((part) => (
          <div
            key="external"
            className={styles.root__spotlight}
            style={{ top: part.start * pxPerMinute, height: part.duration * pxPerMinute, left: 0, width: "100%" }}
          />
        ))}
      {isActive && (
        <>
          <div className={styles.root__spotlight} style={transform ? { ...transform } : undefined} />
          <PointerPopover coordinates={{ x: transform.x, y: transform.y }}>{renderPreview()}</PointerPopover>
        </>
      )}
    </div>
  );
}

/** Pixels of the timeline as minutes, on the time step. */
function toTimelineMinutes(px: number, pxPerMinute: number, timeStep: number): number {
  return Math.round(px / pxPerMinute / timeStep) * timeStep;
}

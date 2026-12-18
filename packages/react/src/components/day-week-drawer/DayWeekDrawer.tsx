import { useEffect, useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useCalendarDateUtils } from "../../date-localization";
import { useEventCallback, useMergedRefs, useMove, useStateRef, useToday } from "../../hooks";
import { pickDropOperation, type Coordinates } from "@weekwise/dnd";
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
  getTimeStepEqualizerModifier,
  toDayMinutes,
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
};

export default function DayWeekDrawer(props: DayWeekDrawerProps) {
  const { targetDate, children, ...rootProps } = props;

  const {
    onEventChange,
    onEventCreate,
    getIsDayDisabled,
    pointerPreviewRenderer,
    eventMap,
    eventDragType,
    acceptsExternalDrop,
    externalDropDuration,
    onExternalDrop,
    ...options
  } = useCalendarContext();
  const { viewportRef, getTimeFrame, pxPerMinute } = useDayWeekViewContext();
  const { hideMinMaxTime, preventOutBoundsChanges, timeStep, hourMin, hourMax, disabled } = options;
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
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isBefore, isToday, targetDate, today]);

  const [{ isActive, transform }, actions, { scrollAdjustmentActiveNodeRect: resizingActiveNodeRect }] =
    useMoveTransform({
      activeNode: rootRef.current,
      // the drawer fills its day column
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

  // A drag from elsewhere over the day: where it would land, `externalDropDuration` from the step
  // under the pointer. The day's rect is measured once per drag and follows the scroll.
  const [external, setExternal, externalRef] = useStateRef<({ top: number; duration: number } & Coordinates) | null>(
    null
  );
  const externalRectRef = useRef<Rect | null>(null);
  const placeExternal = useEventCallback((point: Coordinates) => {
    const element = rootRef.current;
    const blocked = disabled || getIsDayDisabled?.(targetDate) || (preventOutBoundsChanges && todayOrPast.isPast);
    if (!element || blocked) return null;
    externalRectRef.current ??= new Rect(getClientRect(element), element);
    const [frameTop, frameBottom] = getTimeFrame(targetDate).map((x) => Math.ceil(x / timeStep) * timeStep);
    const duration = Math.min(externalDropDuration, frameBottom - frameTop);
    if (duration <= 0) return null;
    const minute = (point.y - externalRectRef.current.top) / pxPerMinute;
    const top = Math.min(Math.max(Math.floor(minute / timeStep) * timeStep, frameTop), frameBottom - duration);
    return { top, duration, ...point };
  });
  const clearExternal = useEventCallback(() => {
    externalRectRef.current = null;
    if (externalRef.current) setExternal(null);
  });

  useEffect(() => {
    const dropTargetElement = rootRef.current;

    if (!dropTargetElement) {
      return;
    }

    const dropTargetData: DayWeekViewDropTargetData = { date: targetDate, allDay: false };
    return register(dropTargetElement, {
      data: dropTargetData,
      onDrop: async (e) => {
        const own = textItemsOf(e.items, eventDragType);
        if (own.length === 0) {
          const place = externalRef.current;
          clearExternal();
          const offset = hideMinMaxTime ? hourMin * 60 : 0;
          if (place) onExternalDrop(targetDate, { from: offset + place.top, duration: place.duration }, e.items);
          return;
        }
        const [eventData] = await Promise.all(
          own.map(async (item) => JSON.parse(await item.getText(eventDragType)) as DayWeekDragItem)
        );

        const transform = getTransform();
        const top = toTimelineMinutes(transform.top, pxPerMinute, timeStep);
        const height = toTimelineMinutes(transform.height, pxPerMinute, timeStep);
        const offset = hideMinMaxTime ? hourMin * 60 : 0;
        const event = eventMap.get(eventData.key);

        // An all-day event dropped on the timeline: an event at the row it was dropped on.
        if (event?.allDay) {
          onEventChange(eventData.key, targetDate, { from: offset + top, duration: height, allDay: false });
          actions.stop({ x: e.x, y: e.y });
          return;
        }

        // An event across midnight was dragged by one of its days: it keeps its length,
        // and its start lands where the grabbed part's start was dropped.
        const startOfEvent = event ? toDayMinutes(dateUtils, event.date, event.date) : 0;
        if (event && startOfEvent + event.duration > 24 * 60) {
          // It passes hours a time frame leaves out: only a frame of the whole day allows it.
          if (preventOutBoundsChanges && (hourMin > 0 || hourMax < 24)) {
            actions.stop({ x: e.x, y: e.y });
            return;
          }
          const partDay = dateUtils.getStartOfDay(dateUtils.fromMillis(eventData.date));
          const grabbedStart = toDayMinutes(dateUtils, event.date, partDay) + offset + eventData.start;
          const fromStart = grabbedStart - startOfEvent;
          const start = offset + top - fromStart;
          const dayShift = Math.floor(start / (24 * 60));
          onEventChange(eventData.key, dateUtils.addDays(targetDate, dayShift), {
            from: start - dayShift * 24 * 60,
            duration: event.duration,
          });
        } else if (hideMinMaxTime) {
          onEventChange(eventData.key, targetDate, {
            from: top + hourMin * 60,
            duration: height,
          });
        } else {
          onEventChange(eventData.key, targetDate, {
            from: top,
            duration: height,
          });
        }

        actions.stop({ x: e.x, y: e.y });
      },
      onDropExit: clearExternal,
      getDropOperationForPoint: (types, allowedOperations, point) => {
        if (acceptsExternalDrop(types)) {
          const place = placeExternal(point);
          const current = externalRef.current;
          if (place?.top !== current?.top || place?.x !== current?.x || place?.y !== current?.y) setExternal(place);
          return place ? pickDropOperation(allowedOperations, "copy") : "cancel";
        }
        if (disabled || !types.has(eventDragType)) return "cancel";

        if (getIsDayDisabled && getIsDayDisabled(targetDate)) {
          return "cancel";
        }

        const { isPast, isToday } = todayOrPast;

        if (preventOutBoundsChanges) {
          if (!isToday && isPast) {
            return "cancel";
          }

          const [top, bottom] = getTimeFrame(targetDate).map((x) => x * pxPerMinute);

          const transform = getTransform();
          if (transform.y < top || transform.y > bottom || (isToday && transform.height > bottom - top)) {
            return "cancel";
          }
        }

        return allowedOperations[0];
      },
    });
  }, [
    acceptsExternalDrop,
    actions,
    clearExternal,
    dateUtils,
    disabled,
    eventDragType,
    eventMap,
    externalRef,
    getIsDayDisabled,
    getTimeFrame,
    getTransform,
    hideMinMaxTime,
    hourMax,
    hourMin,
    onEventChange,
    onExternalDrop,
    placeExternal,
    preventOutBoundsChanges,
    pxPerMinute,
    register,
    setExternal,
    targetDate,
    timeStep,
    todayOrPast,
  ]);

  const { listeners: moveListeners, ref: moveRef } = useMove({
    distance: Math.max(Math.min(5, timeStep), 1),
    // a finger scrolls the calendar: a long press creates an event, as in mobile calendars
    touchDelay: TOUCH_HOLD_DELAY,
    onMoveStart: (e) => {
      if (disabled) {
        return;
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

      if (hideMinMaxTime) {
        onEventCreate(targetDate, {
          from: toMinutes(transform.top) + hourMin * 60,
          duration: toMinutes(transform.height),
        });
      } else {
        onEventCreate(targetDate, {
          from: toMinutes(transform.top),
          duration: toMinutes(transform.height),
        });
      }
    },
    // Escape: no new event
    onMoveCancel: () => actions.stop({ x: 0, y: 0 }),
  });

  const drawerContextValue = useMemo(() => ({ drawerRef: rootRef }), []);

  const handleRootRef = useMergedRefs<HTMLDivElement>(rootRef, moveRef);

  const timeOffsetTitle = formatNowOffset(dateUtils, timeOffset, { hourMin, hideMinMaxTime });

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
      {todayOrPast.isToday && !offLimits && (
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
      {external && (
        <>
          <div
            className={styles.root__spotlight}
            style={{ top: external.top * pxPerMinute, height: external.duration * pxPerMinute, left: 0, width: "100%" }}
          />
          <PointerPopover coordinates={{ x: external.x, y: external.y }}>
            {pointerPreviewRenderer.current?.(targetDate, external.top, external.duration)}
          </PointerPopover>
        </>
      )}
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

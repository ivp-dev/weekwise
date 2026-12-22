import { useEffect, useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { useEventCallback, useMove } from "../../hooks";
import type { MoveEndEvent } from "../../hooks/useMove.types";
import { cx, EVENT_SLOT_ATTRIBUTE, getTimelineSlot, mergeCallbacks, omit, toDayMinutes } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useDayWeekDrawerContext } from "../../contexts/DayWeekDrawerContext";
import { useDayWeekViewContext } from "../../contexts/DayWeekViewContext";
import useCanResizeEvent from "../../hooks/useCanResizeEvent";
import useEventShortcuts from "../../hooks/useEventShortcuts";
import useMoveTransform, { type MoveTransform, type MoveTransformModifier } from "../../hooks/useMoveTransform";
import useRect from "../../hooks/useRect";
import {
  applyMoveTransformModifiers,
  boundingDraggableContainerModifier,
  getTimeStepEqualizerModifier,
} from "@weekwise/core";

import type { DayWeekDragItem, MeasuredEventData } from "../day-week-view";
import { useCalendarDateUtils } from "../../date-localization";

import styles from "./DayWeekEvent.module.css";

export type DayWeekEventProps = HTMLAttributes<HTMLDivElement> & {
  eventData: MeasuredEventData;
  /** Index of the day the card is on. */
  dayIndex: number;
};

export type DayWeekEventTransformContext = "bottom" | "top" | "overlay";

export default function DayWeekEvent(props: DayWeekEventProps) {
  const { eventData, dayIndex, children, ...rootProps } = props;

  const { eventMap, eventDragItems, eventDragType, focusedEventKey, ...options } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const { timeStep, disabled, hideMinMaxTime, hourMin, hourMax } = options;
  // the timeline starts at `hourMin` when the hours outside the time frame are hidden
  const offset = hideMinMaxTime ? hourMin * 60 : 0;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const bottomBarRef = useRef<HTMLDivElement | null>(null);
  const { viewportRef, pxPerMinute, resize, resizing } = useDayWeekViewContext();
  // a time step on screen: the rows are shorter than 60px an hour in a compact calendar
  const stepPx = timeStep * pxPerMinute;
  const { drawerRef } = useDayWeekDrawerContext();
  // The whole event's start: a part shown today may belong to an event from yesterday.
  const canResize = useCanResizeEvent(eventMap.get(eventData.key) ?? eventData) && !disabled;
  const shortcuts = useEventShortcuts(eventData.key);

  const { attributes, isDragging, draggedPayload, overElement, overData, register, setOverlayTransform } =
    useDragAndDrop(({ registerDragSource, draggable, droppable, setTransform, isActive }) => {
      const isDragging = isActive(rootRef.current);
      const [overElement, overData] = isDragging ? ([...droppable.dropTargets].pop() ?? [null, null]) : [null, null];
      // the calendar's own event being dragged, by whichever of its parts
      const items = draggable.isDragging ? [...draggable.dragTargets.values()].shift() : undefined;

      return {
        draggedPayload: items?.find((item) => item[eventDragType] !== undefined)?.[eventDragType] ?? null,
        attributes: draggable.attributes,
        overElement,
        overData,
        isDragging,
        register: registerDragSource,
        setOverlayTransform: setTransform,
      };
    });
  // every part of a dragged event across midnight looks dragged, not only the one picked up
  const isDraggedEvent = useMemo(
    () => draggedPayload !== null && (JSON.parse(draggedPayload) as DayWeekDragItem).key === eventData.key,
    [draggedPayload, eventData.key]
  );

  const activeDrawerRect = useRect(isDragging ? overElement : null);

  const activeNodeResolver = (ctx: DayWeekEventTransformContext | null) => {
    return ctx === "overlay" ? rootRef.current : ctx === "top" ? topBarRef.current : bottomBarRef.current;
  };

  const containerNodeResolver = (ctx: DayWeekEventTransformContext | null) => {
    // the drawer, not the events' container in it: that one leaves a gap on the right
    return ctx === "overlay" ? viewportRef.current : drawerRef.current;
  };

  const [{ isActive, transform, context }, actions] = useMoveTransform<DayWeekEventTransformContext>({
    // over the row of all-day events the pointer is above the timeline: it is not to scroll
    autoScrollEnabled: !overData?.allDay,
    activeNode: activeNodeResolver,
    containerNode: containerNodeResolver,
    modifiers: [
      function overlayTransformModifier({
        activeNodeRect,
        containerNodeRect,
        context,
        transform,
        translate,
        initialTranslate,
      }) {
        // if context is not overlay do nothing
        if (context !== "overlay") {
          return transform;
        }

        if (!containerNodeRect || !activeNodeRect || !activeDrawerRect) {
          return transform;
        }

        transform.x = translate.x + initialTranslate.x - containerNodeRect.left;
        transform.y = translate.y + initialTranslate.y - containerNodeRect.top;

        transform.left = activeDrawerRect.left - containerNodeRect.left;
        transform.width = activeDrawerRect.width;
        transform.top = activeNodeRect.top - containerNodeRect.top;
        transform.height = activeNodeRect.height;

        // An event within one day starts where the pointer puts it, rounded to a time step, as
        // `placeEventRange` places it: the day under the pointer decides the drop and its cursor
        // from the same (`fitsUnderPointer`), so what is drawn is where it lands.
        if (eventData.isStart && eventData.isEnd) {
          const timeline = (hideMinMaxTime ? hourMax - hourMin : 24) * 60;
          const placed = Math.round((eventData.start + translate.y / pxPerMinute) / timeStep) * timeStep;
          const start = Math.min(Math.max(placed, 0), timeline - eventData.duration);
          transform.top += (start - eventData.start) * pxPerMinute;
          return transform;
        }

        let compensation: number;
        if (translate.y > 0) {
          compensation = stepPx - ((initialTranslate.y - activeNodeRect.top) % stepPx);
          transform.top += Math.ceil((translate.y - compensation) / stepPx) * stepPx;
        } else {
          compensation = (initialTranslate.y - activeNodeRect.top) % stepPx;
          transform.top += Math.floor((translate.y + compensation) / stepPx) * stepPx;
        }

        return transform;
      },
      getEventTransformModifiers(stepPx),
    ],
  });

  // Resizing is computed by the view (it may reach into other days); the move transform
  // only keeps auto-scroll running while the pointer is near an edge.
  const moveEndHandler = mergeCallbacks<[MoveEndEvent]>(
    () => resize.end(),
    (e) => {
      actions.stop({ x: e.clientX, y: e.clientY });
    }
  );

  const resizeListeners = (edge: "top" | "bottom") => ({
    onMoveStart: (e: { clientX: number; clientY: number }) => {
      actions.start({ x: e.clientX, y: e.clientY }, edge);
      resize.start(eventData.key, edge, e.clientX, e.clientY);
      return true;
    },
    onMove: (e: { clientX: number; clientY: number }) => {
      actions.move({ x: e.clientX, y: e.clientY });
      resize.move(e.clientX, e.clientY);
    },
    onMoveEnd: moveEndHandler,
    onMoveCancel: () => {
      resize.end(false);
      actions.stop({ x: 0, y: 0 });
    },
  });

  const { listeners: resizeBottomListeners } = useMove(resizeListeners("bottom"));
  const { listeners: resizeTopListeners } = useMove(resizeListeners("top"));

  const isDragginOverlay = isActive && isDragging && context === "overlay";
  // While resized, the view draws the event's new range; its own parts step aside.
  const isResizeSource = resizing?.key === eventData.key;

  // The overlay follows the pointer over every day, marked as blocked where the event cannot go;
  // away from every day it keeps its last place: the transform has no day to fit in.
  const syncTransform = useEventCallback((transform: MoveTransform) => {
    if (context === "overlay" && overElement) {
      setOverlayTransform(transform);
    }
  });

  useEffect(() => {
    syncTransform(transform);
  }, [syncTransform, transform]);

  useEffect(() => {
    // a disabled calendar: the card stays clickable, for the content of `renderEvent`, but is not dragged
    if (!rootRef.current || disabled) {
      return undefined;
    }

    const item: DayWeekDragItem = { ...omit(eventData, "rect"), date: dateUtils.toMillis(eventData.date) };
    const payload = JSON.stringify(item);

    return register(rootRef.current, {
      // the point grabbed, in minutes from the start of the whole event: a part shown today may
      // belong to an event from yesterday
      getItems(_source, point) {
        const day = drawerRef.current;
        if (!day) return eventDragItems(eventData.key, payload);
        const event = eventMap.get(eventData.key) ?? eventData;
        const minute = offset + (point.y - day.getBoundingClientRect().top) / pxPerMinute;
        return eventDragItems(eventData.key, payload, minute - toDayMinutes(dateUtils, eventData.date, event.date));
      },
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
  }, [actions, dateUtils, disabled, drawerRef, eventData, eventDragItems, eventMap, offset, pxPerMinute, register]);

  const rootClassName = cx(rootProps.className, styles.root, {
    [styles.root_isDragging]: isDragginOverlay || isDraggedEvent,
    [styles.root_isResizeSource]: isResizeSource,
    [styles.root_isDimmed]: resizing !== null && !isResizeSource,
    [styles.root_isDisabled]: disabled,
  });

  const rootStyle = {
    ...rootProps.style,
    top: `${eventData.rect.y}%`,
    left: `${eventData.rect.x}%`,
    width: `${eventData.rect.width}%`,
    height: `${eventData.rect.height}%`,
  };

  const handlePointerDown = useEventCallback(mergeCallbacks(rootProps.onPointerDown, (e) => e.stopPropagation()));

  return (
    <>
      <div
        {...rootProps}
        {...attributes}
        ref={rootRef}
        className={rootClassName}
        style={rootStyle}
        onPointerDown={handlePointerDown}
        onDoubleClick={shortcuts.onDoubleClick}
        data-key={String(eventData.key)}
        data-focused={focusedEventKey === String(eventData.key) ? "" : undefined}
        data-continues-before={eventData.isStart ? undefined : ""}
        data-continues-after={eventData.isEnd ? undefined : ""}
      >
        {/* Edges only where the event starts and ends, not at midnight between its days; `data-edge`
            is for the page's styles, as in @weekwise/dom */}
        {canResize && eventData.isStart && (
          <div {...resizeTopListeners} ref={topBarRef} data-edge="top" className={styles.root__resizeTop} />
        )}
        <div
          role="button"
          tabIndex={0}
          {...{ [EVENT_SLOT_ATTRIBUTE]: getTimelineSlot(dayIndex, eventData.start) }}
          className={styles.root__container}
          onKeyDown={shortcuts.onKeyDown}
        >
          {children}
        </div>
        {canResize && eventData.isEnd && (
          <div {...resizeBottomListeners} ref={bottomBarRef} data-edge="bottom" className={styles.root__resizeBottom} />
        )}
      </div>
    </>
  );
}

function getEventTransformModifiers(timeStep: number): MoveTransformModifier<DayWeekEventTransformContext> {
  return (args) => {
    const modifiers: MoveTransformModifier<DayWeekEventTransformContext>[] = [getTimeStepEqualizerModifier(timeStep)];

    if (args.context === "overlay") {
      modifiers.push(boundingDraggableContainerModifier);
    }

    return applyMoveTransformModifiers(modifiers, args);
  };
}

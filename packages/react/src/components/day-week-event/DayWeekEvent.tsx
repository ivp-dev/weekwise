import { useEffect, useRef } from "react";
import type { DetailedHTMLProps, HTMLAttributes } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { useEventCallback, useMergedRefs, useMove } from "../../hooks";
import type { MoveEndEvent } from "../../hooks/useMove.types";
import { cx, mergeCallbacks, omit } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useDayWeekViewContext } from "../../contexts/DayWeekViewContext";
import useAbsEventRect from "../../hooks/useAbsEventRect";
import useCanResizeEvent from "../../hooks/useCanResizeEvent";
import useMoveTransform, {
  type MoveTransform,
  type MoveTransformModifier,
} from "../../hooks/useMoveTransform";
import useRect from "../../hooks/useRect";
import {
  applyMoveTransformModifiers,
  boundingDraggableContainerModifier,
  getTimeStepEqualizerModifier,
} from "@weekwise/core";

import type { DayWeekDragItem, MeasuredEventData } from "../day-week-view";
import { useCalendarDateUtils } from "../../date-localization";

import styles from "./DayWeekEvent.module.css";

export type DayWeekEventProps = DetailedHTMLProps<
  HTMLAttributes<HTMLDivElement>,
  HTMLDivElement
> & {
  eventData: MeasuredEventData;
};

export type DayWeekEventTransformContext = "bottom" | "top" | "overlay";

export default function DayWeekEvent(props: DayWeekEventProps) {
  const { ref: forwardedRef, eventData, children, ...rootProps } = props;

  const { eventMap, ...options } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const { timeStep, preventOutBoundsChanges, disabled } = options;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const bottomBarRef = useRef<HTMLDivElement | null>(null);
  const { viewportRef, getTimeFrame, pxPerMinute, resize, resizing } = useDayWeekViewContext();
  // a time step on screen: the rows are shorter than 60px an hour in a compact calendar
  const stepPx = timeStep * pxPerMinute;
  const absEventRect = useAbsEventRect(rootRef, eventData.rect);
  // The whole event's start: a part shown today may belong to an event from yesterday.
  const canResize = useCanResizeEvent(eventMap.get(eventData.key)?.date ?? eventData.date, absEventRect);

  const { attributes, isDragging, overElement, overData, register, setOverlayTransform } =
    useDragAndDrop(({ registerDragSource, draggable, droppable, setTransform, isActive }) => {
      const isDragging = isActive(rootRef.current);
      const [overElement, overData] = isDragging
        ? ([...droppable.dropTargets].pop() ?? [null, null])
        : [null, null];

      return {
        attributes: draggable.attributes,
        overElement,
        overData,
        isDragging,
        register: registerDragSource,
        setOverlayTransform: setTransform,
      };
    });

  const activeDrawerRect = useRect(isDragging ? overElement : null);

  const activeNodeResolver = (ctx: DayWeekEventTransformContext | null) => {
    return ctx === "overlay"
      ? rootRef.current
      : ctx === "top"
        ? topBarRef.current
        : bottomBarRef.current;
  };

  const containerNodeResolver = (ctx: DayWeekEventTransformContext | null) => {
    return ctx === "overlay"
      ? viewportRef.current
      : // parent element is the drawer that has right padding
        // so we need to take next the parent of the drawer to
        // get full container width
        (rootRef.current?.parentElement?.parentElement ?? null);
  };

  const [{ isActive, transform, context }, actions] =
    useMoveTransform<DayWeekEventTransformContext>({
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
        function boundingDragTimeFrameModifier({ transform, context }) {
          if (!preventOutBoundsChanges) {
            return transform;
          }

          if (context !== "overlay" || !overData) {
            return transform;
          }

          const [top, bottom] = getTimeFrame(overData.date).map(
            (x) => Math.ceil(x / timeStep) * stepPx
          );
          // top edge
          if (transform.top < top) {
            transform.top = top;
          }

          // bottom edge
          if (transform.top + transform.height > bottom) {
            transform.top = bottom - transform.height;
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
  });

  const { listeners: resizeBottomListeners } = useMove(resizeListeners("bottom"));
  const { listeners: resizeTopListeners } = useMove(resizeListeners("top"));

  const handleRootRef = useMergedRefs(
    rootRef,
    forwardedRef
  );
  const isDragginOverlay = isActive && isDragging && context === "overlay";
  // While resized, the view draws the event's new range; its own parts step aside.
  const isResizeSource = resizing?.key === eventData.key;

  // Away from every day the overlay keeps its last place: the transform has no day to fit in.
  const syncTransform = useEventCallback((transform: MoveTransform) => {
    if (context === "overlay" && overElement) {
      setOverlayTransform(transform);
    }
  });

  useEffect(() => {
    syncTransform(transform);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncTransform, ...Object.values(transform)]);

  useEffect(() => {
    if (!rootRef.current) {
      return;
    }

    const item: DayWeekDragItem = { ...omit(eventData, "rect"), date: dateUtils.toMillis(eventData.date) };
    const items = [{ ["event"]: JSON.stringify(item) }];

    return register(rootRef.current, {
      getItems() {
        return items;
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
  }, [actions, eventData, register]);

  const rootClassName = cx(rootProps.className, styles.root, {
    [styles.root_isDragging]: isDragginOverlay,
    [styles.root_isResizeSource]: isResizeSource,
    [styles.root_isDisabled]: disabled,
  });

  const rootStyle = {
    ...rootProps.style,
    top: `${eventData.rect.y}%`,
    left: `${eventData.rect.x}%`,
    width: `${eventData.rect.width}%`,
    height: `${eventData.rect.height}%`,
  };

  const handlePointerDown = useEventCallback(
    mergeCallbacks(rootProps.onPointerDown, (e) => e.stopPropagation())
  );

  return (
    <>
      <div
        {...rootProps}
        {...attributes}
        ref={handleRootRef}
        className={rootClassName}
        style={rootStyle}
        onPointerDown={handlePointerDown}
        data-continues-before={eventData.isStart ? undefined : ""}
        data-continues-after={eventData.isEnd ? undefined : ""}
      >
        {/* Edges only where the event starts and ends, not at midnight between its days. */}
        {canResize && eventData.isStart && (
          <div {...resizeTopListeners} ref={topBarRef} className={styles.root__resizeTop} />
        )}
        <div role="button" tabIndex={0} className={styles.root__container}>
          {children}
        </div>
        {canResize && eventData.isEnd && (
          <div {...resizeBottomListeners} ref={bottomBarRef} className={styles.root__resizeBottom} />
        )}
      </div>
    </>
  );
}

function getEventTransformModifiers(
  timeStep: number
): MoveTransformModifier<DayWeekEventTransformContext> {
  return (args) => {
    const modifiers: MoveTransformModifier<DayWeekEventTransformContext>[] = [
      getTimeStepEqualizerModifier(timeStep),
    ];

    if (args.context === "overlay") {
      modifiers.push(boundingDraggableContainerModifier);
    }

    return applyMoveTransformModifiers(modifiers, args);
  };
}
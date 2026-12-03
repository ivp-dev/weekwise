import { useEffect, useRef } from "react";
import type { DetailedHTMLProps, HTMLAttributes, ReactNode } from "react";

import { useDragAndDrop, useEventCallback, useMergedRefs, useMove } from "../../hooks";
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
  boundingResizableContainerModifier,
  getTimeStepEqualizerModifier,
} from "@weekwise/core";

import PointerPopover from "../pointer-popover";
import type { MeasuredEventData } from "../day-week-view";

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

  const { onEventChange, pointerPreviewRenderer, ...options } = useCalendarContext();
  const { timeStep, hourMin, preventOutBoundsChanges, hideMinMaxTime, disabled } = options;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const bottomBarRef = useRef<HTMLDivElement | null>(null);
  const { viewportRef, getTimeFrame } = useDayWeekViewContext();
  const absEventRect = useAbsEventRect(rootRef, eventData.rect);
  const canResize = useCanResizeEvent(eventData.date, absEventRect);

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
      autoScrollEnabled: !isDragging,
      activeNode: activeNodeResolver,
      containerNode: containerNodeResolver,
      modifiers: [
        function resizeEventModifier({
          activeNodeRect,
          containerNodeRect,
          context,
          transform,
          translate,
          initialTranslate,
        }) {
          if (
            (context !== "bottom" && context !== "top") ||
            !absEventRect ||
            !activeNodeRect ||
            !containerNodeRect
          ) {
            return transform;
          }

          transform.x = transform.left + initialTranslate.x;
          transform.y = transform.top + initialTranslate.y;

          transform.left = 0;
          transform.top = absEventRect.y;
          transform.height = absEventRect.height;
          transform.width = containerNodeRect.width;

          let compensation: number, translateY: number;
          if (context === "top") {
            compensation = initialTranslate.y - activeNodeRect.top;
            translateY = Math.floor((translate.y + compensation) / timeStep) * timeStep;
          } else {
            compensation = activeNodeRect.bottom - initialTranslate.y;
            translateY = Math.ceil((translate.y - compensation) / timeStep) * timeStep;
          }

          if (context === "top") {
            if (transform.top + translateY + timeStep >= absEventRect.y + absEventRect.height) {
              transform.top = absEventRect.y + absEventRect.height - timeStep;
              transform.height = Math.max(
                translateY + timeStep * 2 - absEventRect.height,
                timeStep
              );
            } else {
              transform.top += translateY;
              transform.height -= translateY;
            }
          } else {
            if (transform.height + translateY <= timeStep) {
              transform.top += transform.height - timeStep + translateY;
              transform.height = Math.max(
                Math.abs(translateY + transform.height - timeStep * 2),
                timeStep
              );
            } else {
              transform.height += translateY;
            }
          }

          return transform;
        },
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
            compensation = timeStep - ((initialTranslate.y - activeNodeRect.top) % timeStep);
            transform.top += Math.ceil((translate.y - compensation) / timeStep) * timeStep;
          } else {
            compensation = (initialTranslate.y - activeNodeRect.top) % timeStep;
            transform.top += Math.floor((translate.y + compensation) / timeStep) * timeStep;
          }

          return transform;
        },
        function boundingResizeTimeFrameModifier({ transform, context }) {
          if (!preventOutBoundsChanges) {
            return transform;
          }

          if ((context !== "bottom" && context !== "top") || !absEventRect) {
            return transform;
          }

          const [top, bottom] = getTimeFrame(eventData.date).map(
            (x) => Math.ceil(x / timeStep) * timeStep
          );

          // bottom boundary
          if (absEventRect.y >= top && transform.top < top) {
            transform.height -= top - transform.top;
            transform.top = top;
          }

          // top boundary
          if (
            absEventRect.y + absEventRect.height <= bottom &&
            transform.top + transform.height > bottom
          ) {
            transform.height -= transform.top - (bottom - transform.height);
            transform.top = bottom - transform.height;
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
            (x) => Math.ceil(x / timeStep) * timeStep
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
        getEventTransformModifiers(timeStep),
      ],
    });

  const moveEndHandler = mergeCallbacks<[MoveEndEvent]>(
    () => {
      if (hideMinMaxTime) {
        onEventChange(eventData.key, eventData.date, {
          from: transform.top + hourMin * 60,
          duration: transform.height,
        });
      } else {
        onEventChange(eventData.key, eventData.date, {
          from: transform.top,
          duration: transform.height,
        });
      }
    },
    (e) => {
      actions.stop({ x: e.clientX, y: e.clientY });
    }
  );

  const { listeners: resizeBottomListeners } = useMove({
    onMoveStart: (e) => (actions.start({ x: e.clientX, y: e.clientY }, "bottom"), true),
    onMove: (e) => {
      actions.move({ x: e.clientX, y: e.clientY });
    },
    onMoveEnd: moveEndHandler,
  });

  const { listeners: resizeTopListeners } = useMove({
    onMoveStart: (e) => (actions.start({ x: e.clientX, y: e.clientY }, "top"), true),
    onMove: (e) => {
      actions.move({ x: e.clientX, y: e.clientY });
    },
    onMoveEnd: moveEndHandler,
  });

  const handleRootRef = useMergedRefs(
    rootRef,
    forwardedRef
  );
  const isDragginOverlay = isActive && isDragging && context === "overlay";
  const isResizingEvent = isActive && !isDragging && (context === "top" || context === "bottom");

  const syncTransform = useEventCallback((transform: MoveTransform) => {
    if (context === "overlay") {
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

    const items = [{ ["event"]: JSON.stringify(omit(eventData, "rect")) }];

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

  const renderPreview = (): ReactNode => {
    return pointerPreviewRenderer.current?.(eventData.date, transform.top, transform.height);
  };

  const rootClassName = cx(rootProps.className, styles.root, {
    [styles.root_isDragging]: isDragginOverlay,
    [styles.root_isResizing]: isResizingEvent,
    [styles.root_isDisabled]: disabled,
  });

  const rootStyle = {
    ...rootProps.style,
    top: `${eventData.rect.y}%`,
    left: `${eventData.rect.x}%`,
    width: `${eventData.rect.width}%`,
    height: `${eventData.rect.height}%`,
    // While resizing, span the day's event area like @weekwise/dom does; the transform's
    // width is the whole drawer, which would overflow into the column gap and the next day.
    ...(isResizingEvent ? { ...transform, left: 0, width: "100%" } : null),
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
      >
        {canResize && (
          <div {...resizeTopListeners} ref={topBarRef} className={styles.root__resizeTop} />
        )}
        <div role="button" tabIndex={0} className={styles.root__container}>
          {children}
        </div>
        {canResize && (
          <div {...resizeBottomListeners} ref={bottomBarRef} className={styles.root__resizeBottom} />
        )}
      </div>
      {isResizingEvent && (
        <PointerPopover coordinates={transform}>{renderPreview()}</PointerPopover>
      )}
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

    if (args.context === "bottom" || args.context === "top") {
      modifiers.push(boundingResizableContainerModifier);
    } else if (args.context === "overlay") {
      modifiers.push(boundingDraggableContainerModifier);
    }

    return applyMoveTransformModifiers(modifiers, args);
  };
}
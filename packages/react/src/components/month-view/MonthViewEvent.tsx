import { useEffect, useRef } from "react";
import type { DetailedHTMLProps, HTMLAttributes, Ref } from "react";

import { useDragAndDrop, useEventCallback, useMergedRefs } from "../../hooks";
import type { MoveTransform } from "../../hooks/useMoveTransform";
import useMoveTransform from "../../hooks/useMoveTransform";
import useRect from "../../hooks/useRect";
import { cx } from "@weekwise/core";

import type { EventData } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarViewportContext } from "../../contexts/CalendarViewportContext";

import styles from "./MonthView.module.css";

export type MonthViewEventProps = DetailedHTMLProps<
  HTMLAttributes<HTMLDivElement>,
  HTMLDivElement
> & {
  eventData: EventData<unknown>;
};

export default function MonthViewEvent(props: MonthViewEventProps) {
  const { ref: forwardedRef, eventData, children, ...rootProps } = props;

  const { disabled } = useCalendarContext();
  const { viewportRef } = useCalendarViewportContext();

  const rootRef = useRef<HTMLDivElement | null>(null);

  const { attributes, isDragging, overElement, register, setOverlayTransform } = useDragAndDrop(
    ({ registerDragSource, draggable, droppable, setTransform, isActive }) => {
      const isDragging = isActive(rootRef.current);
      const [overElement] = isDragging
        ? ([...droppable.dropTargets].pop() ?? [null])
        : [null];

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

  const [{ isActive, transform, context }, actions] = useMoveTransform({
    autoScrollEnabled: false,
    activeNode: () => rootRef.current,
    containerNode: () => viewportRef.current,
    modifiers: [
      function overlayTransformModifier({
        activeNodeRect,
        containerNodeRect,
        transform,
        translate,
        initialTranslate,
      }) {
        if (!containerNodeRect || !activeNodeRect || !overDayRect) {
          return transform;
        }

        transform.x = translate.x + initialTranslate.x - containerNodeRect.left;
        transform.y = translate.y + initialTranslate.y - containerNodeRect.top;

        transform.left = overDayRect.left - containerNodeRect.left;
        transform.width = overDayRect.width;
        transform.top = activeNodeRect.top - containerNodeRect.top;
        transform.height = activeNodeRect.height;

        return transform;
      },
    ],
  });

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
    if (!rootRef.current || disabled) {
      return;
    }

    const items = [{ ["event"]: JSON.stringify(eventData) }];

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
  }, [actions, disabled, eventData, register]);

  const handleRootRef = useMergedRefs(
    rootRef,
    forwardedRef as Ref<HTMLDivElement> | undefined
  );

  return (
    <div
      {...rootProps}
      {...attributes}
      ref={handleRootRef}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cx(rootProps.className, styles.root__event, {
        [styles.root__event_isDragging]: isDragging,
      })}
    >
      {children}
    </div>
  );
}
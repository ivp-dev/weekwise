import { useMemo, useRef, useState } from "react";
import type { CSSProperties, HTMLAttributes } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { cx } from "@weekwise/core";

import type { EventData, EventPart } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarViewportContext } from "../../contexts/CalendarViewportContext";
import { useIsomorphicLayoutEffect } from "../../hooks";
import Portal from "../../portal";

import PointerPopover from "../pointer-popover";

import styles from "./DragOverlay.module.css";

/** The dragged event is drawn whole, whichever of its parts was picked up. */
const WHOLE_EVENT: EventPart = { isStart: true, isEnd: true };

export type DragOverlayProps = HTMLAttributes<HTMLDivElement> & {
  /**
   * Whether to render the pointer time preview popover while dragging.
   * Disabled in views where the overlay transform does not map to minutes.
   */
  showPreview?: boolean;
  /** Height of a minute in pixels, to read the overlay transform as minutes for the preview. */
  pxPerMinute?: number;
};

export default function DragOverlay({ showPreview = true, pxPerMinute = 1, ...props }: DragOverlayProps) {
  const { eventMap, eventRenderer, pointerPreviewRenderer, view } = useCalendarContext();
  const { viewportRef } = useCalendarViewportContext();

  const { isDragging, canDrop, dropData, eventItem, source, x, y, ...transform } = useDragAndDrop(
    ({ draggable, overlay, droppable, canDrop }) => {
      const dropData = [...droppable.dropTargets.values()].shift();
      const items = [...draggable.dragTargets.values()].shift();

      return {
        ...overlay.transform,
        source: [...draggable.dragTargets.keys()].shift() ?? null,
        canDrop: canDrop(),
        dropData,
        eventItem: items ? items.filter((item) => item.event)[0] : null,
        isDragging: draggable.isDragging,
        x: draggable.x,
        y: draggable.y,
      };
    }
  );

  const eventValue = useMemo(() => {
    if (!eventItem) {
      return null;
    }

    // the drag payload is serialized, so render the original value instead of the parsed one
    const { key } = JSON.parse(eventItem.event) as EventData;
    return eventMap.get(key)?.value ?? null;
  }, [eventItem, eventMap]);

  // Released where the event cannot go (or the pointer left the calendar): the browser
  // plays its own "return" animation of the (invisible) drag image before it ends the drag,
  // and the event stays faded until then. The overlay flies back onto the event meanwhile.
  const lastTransformRef = useRef<typeof transform | null>(null);
  const [returning, setReturning] = useState<{ container: HTMLElement; style: CSSProperties } | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (!isDragging || dropData) {
      lastTransformRef.current = isDragging ? transform : null;
      setReturning(null);
      return;
    }
    const from = lastTransformRef.current;
    const container = viewportRef.current;
    if (returning || !from || !source || !container) return;

    const sourceRect = source.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    setReturning({
      container,
      style: {
        left: sourceRect.left - containerRect.left,
        top: sourceRect.top - containerRect.top,
        width: sourceRect.width,
        height: sourceRect.height,
        "--ww-return-left": `${from.left}px`,
        "--ww-return-top": `${from.top}px`,
        "--ww-return-width": `${from.width}px`,
        "--ww-return-height": `${from.height}px`,
      } as CSSProperties,
    });
  });

  if (!isDragging) {
    return null;
  }

  if (!dropData) {
    return returning ? (
      <Portal container={returning.container}>
        <div {...props} className={cx(props.className, styles.root, styles.root_isReturning)} style={returning.style}>
          {eventValue != null ? eventRenderer.current?.(eventValue, view, WHOLE_EVENT) : null}
        </div>
      </Portal>
    ) : null;
  }

  // Native drag and drop ignores CSS cursors, and macOS shows no "not allowed" cursor
  // for `dropEffect = "none"`: over a day or time the event cannot be dropped on, the
  // overlay stays, marked as blocked.
  const isBlocked = !canDrop;

  return (
    <Portal container={viewportRef.current}>
      <div
        {...props}
        className={cx(props.className, styles.root, {
          [styles.root_isDragging]: isDragging,
          [styles.root_isBlocked]: isBlocked,
        })}
        style={{ ...transform }}
      >
        {eventValue != null ? eventRenderer.current?.(eventValue, view, WHOLE_EVENT) : null}
      </div>
      {showPreview && !isBlocked && (
        <PointerPopover coordinates={{ x, y }}>
          {dropData
            ? pointerPreviewRenderer.current?.(
                dropData.date,
                Math.round(transform.top / pxPerMinute),
                Math.round(transform.height / pxPerMinute)
              )
            : null}
        </PointerPopover>
      )}
    </Portal>
  );
}
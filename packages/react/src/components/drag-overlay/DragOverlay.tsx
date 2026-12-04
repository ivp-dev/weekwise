import { useMemo } from "react";
import type { HTMLAttributes } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { cx } from "@weekwise/core";

import type { EventData, EventPart } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarViewportContext } from "../../contexts/CalendarViewportContext";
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
};

export default function DragOverlay({ showPreview = true, ...props }: DragOverlayProps) {
  const { eventMap, eventRenderer, pointerPreviewRenderer, view } = useCalendarContext();
  const { viewportRef } = useCalendarViewportContext();

  const { isDragging, canDrop, dropData, eventItem, x, y, ...transform } = useDragAndDrop(
    ({ draggable, overlay, droppable, canDrop }) => {
      const dropData = [...droppable.dropTargets.values()].shift();
      const items = [...draggable.dragTargets.values()].shift();

      return {
        ...overlay.transform,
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

  // Outside the calendar there is nowhere to draw the overlay.
  if (!isDragging || !dropData) {
    return null;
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
            ? pointerPreviewRenderer.current?.(dropData.date, transform.top, transform.height)
            : null}
        </PointerPopover>
      )}
    </Portal>
  );
}
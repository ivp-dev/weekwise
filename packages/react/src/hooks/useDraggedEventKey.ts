import { useMemo } from "react";

import type { EventKey } from "@weekwise/core";
import { useDragAndDrop } from "@weekwise/dnd/react";

import { useCalendarContext } from "../contexts/CalendarContext";

/**
 * The calendar's own event being dragged, by whichever of its parts, wherever in the calendar: none
 * once it ends, and none for a drag from elsewhere.
 */
export default function useDraggedEventKey(): EventKey | undefined {
  const { eventDragType } = useCalendarContext();
  const payload = useDragAndDrop(({ draggable }) => {
    if (!draggable.isDragging) return undefined;
    const [items] = draggable.dragTargets.values();
    return items?.find((item) => item[eventDragType] !== undefined)?.[eventDragType];
  });
  return useMemo(() => (payload === undefined ? undefined : (JSON.parse(payload) as { key: EventKey }).key), [payload]);
}

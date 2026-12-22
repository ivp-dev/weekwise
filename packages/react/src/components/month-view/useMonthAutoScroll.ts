import { useEffect, useRef, type RefObject } from "react";

import type { Coordinates } from "@weekwise/core";
import { createAutoScroller, type DragAndDropState } from "@weekwise/dnd";
import { useDragAndDropContext } from "@weekwise/dnd/react";

import { useEventCallback } from "../../hooks";
import useRefWithInit from "../../hooks/useRefWithInit";

export interface MonthAutoScroll {
  /** The gesture is at `pointer`; `onScroll` runs as the weeks move under it, still or not. */
  follow: (pointer: Coordinates, onScroll?: () => void) => void;
  stop: () => void;
}

/**
 * Scrolls a month taller than the calendar while a gesture is held near its top or bottom: a drag
 * of the store by itself while `scrolls` says so, a resize by `follow`.
 */
export default function useMonthAutoScroll(
  scrollerRef: RefObject<HTMLElement | null>,
  scrolls: (state: DragAndDropState) => boolean
): MonthAutoScroll {
  const api = useDragAndDropContext();
  const onScrollRef = useRef<(() => void) | undefined>(undefined);

  const autoScroll = useRefWithInit((): MonthAutoScroll => {
    const scroller = createAutoScroller({ onScroll: () => onScrollRef.current?.() });
    return {
      follow(pointer, onScroll) {
        onScrollRef.current = onScroll;
        scroller.update({ pointer, containers: scrollerRef.current ? [scrollerRef.current] : [] });
      },
      stop: scroller.stop,
    };
  }).current;

  // not a selected slice: the view does not render on every move of the pointer
  const isDraggingRef = useRef(false);
  const handleDrag = useEventCallback((state: DragAndDropState) => {
    const { isDragging, x, y } = state.draggable;
    if (isDragging && scrolls(state)) autoScroll.follow({ x, y });
    else if (isDraggingRef.current) autoScroll.stop();
    isDraggingRef.current = isDragging;
  });
  useEffect(() => api.subscribe(handleDrag), [api, handleDrag]);
  useEffect(() => autoScroll.stop, [autoScroll]);

  return autoScroll;
}

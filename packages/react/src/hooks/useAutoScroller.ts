/* oxlint-disable react-hooks/exhaustive-deps */
import { useCallback, useEffect, useMemo, useRef } from "react";

import type { ClientRect, Coordinates } from "@weekwise/core";

import { getScrollDirectionAndSpeed } from "@weekwise/core";
import { useInterval } from "./useInterval";
import useScrollIntent, { type ScrollDirection as Direction } from "./useScrollIntent";

enum AutoScrollActivator {
  Pointer,
  DraggableRect,
}

enum TraversalOrder {
  TreeOrder,
  ReversedTreeOrder,
}

export function useAutoScroller(args: UseAutoScrollerParams) {
  const {
    acceleration,
    activator = AutoScrollActivator.Pointer,
    canScroll,
    enabled,
    interval = 5,
    pointerCoordinates,
    order = TraversalOrder.TreeOrder,
    delta,
    threshold,
    activeNodeRect,
    scrollableAncestors,
    scrollableAncestorsRects,
  } = args;

  const [setAutoScrollInterval, clearAutoScrollInterval] = useInterval();

  const scrollIntent = useScrollIntent({ delta, disabled: !enabled });
  const scrollSpeed = useRef<Coordinates>({ x: 0, y: 0 });
  const scrollDirection = useRef<ScrollDirection>({ x: 0, y: 0 });
  const scrollContainerRef = useRef<Element | null>(null);
  const sortedScrollableAncestorsWithRects = useMemo<[Element[], ClientRect[]]>(
    () =>
      order === TraversalOrder.TreeOrder
        ? [[...scrollableAncestors].reverse(), [...scrollableAncestorsRects].reverse()]
        : [[...scrollableAncestors], [...scrollableAncestorsRects]],
    [order, scrollableAncestors, scrollableAncestorsRects]
  );

  const rect = useMemo(() => {
    switch (activator) {
      case AutoScrollActivator.Pointer:
        return pointerCoordinates
          ? {
              top: pointerCoordinates.y,
              bottom: pointerCoordinates.y,
              left: pointerCoordinates.x,
              right: pointerCoordinates.x,
            }
          : null;
      case AutoScrollActivator.DraggableRect:
        return activeNodeRect;
    }
  }, [activator, activeNodeRect, pointerCoordinates]);

  const autoScroll = useCallback(() => {
    const scrollContainer = scrollContainerRef.current;

    if (!scrollContainer) {
      return;
    }

    const scrollLeft = scrollSpeed.current.x * scrollDirection.current.x;
    const scrollTop = scrollSpeed.current.y * scrollDirection.current.y;

    scrollContainer.scrollBy(scrollLeft, scrollTop);
  }, []);

  useEffect(() => {
    const [scrollableAncestors, scrollableAncestorsRects] = sortedScrollableAncestorsWithRects;

    if (!enabled || !scrollableAncestors.length || !rect) {
      clearAutoScrollInterval();
      return;
    }

    for (const [index, scrollContainer] of scrollableAncestors.entries()) {
      if (!scrollContainer || canScroll?.(scrollContainer) === false) {
        continue;
      }

      const scrollContainerRect = scrollableAncestorsRects[index];

      if (!scrollContainerRect) {
        continue;
      }

      const { direction, speed } = getScrollDirectionAndSpeed(
        scrollContainer,
        scrollContainerRect,
        rect,
        acceleration,
        threshold
      );

      for (const axis of ["x", "y"] as const) {
        if (!scrollIntent[axis][direction[axis] as Direction]) {
          speed[axis] = 0;
          direction[axis] = 0;
        }
      }

      if (speed.x > 0 || speed.y > 0) {
        clearAutoScrollInterval();
        setAutoScrollInterval(autoScroll, interval);

        scrollContainerRef.current = scrollContainer;
        scrollSpeed.current = speed;
        scrollDirection.current = direction;
        return;
      }
    }

    scrollSpeed.current = { x: 0, y: 0 };
    scrollDirection.current = { x: 0, y: 0 };

    clearAutoScrollInterval();
  }, [
    acceleration,
    autoScroll,
    canScroll,
    enabled,
    interval,
    rect,
    scrollableAncestors,
    sortedScrollableAncestorsWithRects,
    threshold,
    clearAutoScrollInterval,
    setAutoScrollInterval,

    ...Object.entries(rect || {}),
    ...Object.entries(scrollIntent),
    ...Object.entries(threshold || {}),
  ]);
}

interface UseAutoScrollerParams {
  enabled: boolean;
  pointerCoordinates: Coordinates | null;
  delta: Coordinates;
  acceleration?: number;
  activator?: AutoScrollActivator;
  canScroll?: CanScroll;
  interval?: number;
  activeNodeRect: ClientRect | null;
  scrollableAncestors: Element[];
  scrollableAncestorsRects: ClientRect[];
  layoutShiftCompensation?:
    | boolean
    | {
        x: boolean;
        y: boolean;
      };
  order?: TraversalOrder;
  threshold?: {
    x: number;
    y: number;
  };
}

interface ScrollDirection {
  x: 0 | Direction;
  y: 0 | Direction;
}

type CanScroll = (element: Element) => boolean;

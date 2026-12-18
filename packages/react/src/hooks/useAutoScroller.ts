import { useEffect } from "react";

import type { ClientRect, Coordinates } from "@weekwise/core";
import { createAutoScroller, type AutoScrollerOptions } from "@weekwise/dnd";

import useRefWithInit from "./useRefWithInit";

interface UseAutoScrollerParams extends Omit<AutoScrollerOptions, "onScroll"> {
  /** Off: no scrolling, and the move is forgotten. */
  enabled: boolean;
  pointerCoordinates: Coordinates | null;
  activeNodeRect: ClientRect | null;
  /** The moved element's scrollable ancestors, innermost first. */
  scrollableAncestors: readonly Element[];
}

/**
 * Scrolls the moved element's containers while the move is held near their edges: the
 * `createAutoScroller` of `@weekwise/dnd`. Its options are taken once, on mount.
 */
export function useAutoScroller(params: UseAutoScrollerParams) {
  const { enabled, pointerCoordinates, activeNodeRect, scrollableAncestors, ...options } = params;
  const scroller = useRefWithInit(() => createAutoScroller(options)).current;

  // the effect follows the numbers, not the objects made anew each render
  const x = pointerCoordinates?.x;
  const y = pointerCoordinates?.y;
  const rect = activeNodeRect && {
    top: activeNodeRect.top,
    left: activeNodeRect.left,
    width: activeNodeRect.width,
    height: activeNodeRect.height,
  };
  const { top, left, width, height } = rect ?? {};

  useEffect(() => {
    if (!enabled) {
      scroller.stop();
      return;
    }
    const pointer = x === undefined || y === undefined ? null : { x, y };
    const activeRect =
      top === undefined || left === undefined || width === undefined || height === undefined
        ? null
        : { top, left, width, height, right: left + width, bottom: top + height };
    scroller.update({ pointer, activeRect, containers: scrollableAncestors });
  }, [enabled, scroller, scrollableAncestors, x, y, top, left, width, height]);

  useEffect(() => () => scroller.stop(), [scroller]);
}

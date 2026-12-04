import { useState, type RefObject } from "react";

import { getMonthLaneCount } from "@weekwise/core";

import { useIsomorphicLayoutEffect, useResizeObserver } from "../../hooks";

/**
 * Number of event lanes that fit into the month's week rows, at most `maxLanes`. Rows share
 * the grid's height, so a short calendar shows fewer lanes and more "+N more" instead of
 * cutting events off. `maxLanes` until the rows are measured.
 */
export default function useMonthLanes(viewportRef: RefObject<HTMLElement | null>, maxLanes: number) {
  const [lanes, setLanes] = useState(maxLanes);

  const measure = () => {
    const week = viewportRef.current?.firstElementChild;
    // 0 until the row is laid out (or while it is hidden): keep the lanes it had
    if (week?.clientHeight) setLanes(getMonthLaneCount(week.clientHeight, maxLanes));
  };

  const resizeObserver = useResizeObserver(measure);

  useIsomorphicLayoutEffect(() => {
    measure();
    const week = viewportRef.current?.firstElementChild;
    if (week) resizeObserver?.observe(week);
    return () => {
      if (week) resizeObserver?.unobserve(week);
    };
  }, [resizeObserver, maxLanes]);

  return lanes;
}

import { useState, type RefObject } from "react";

import type { MeasuredEventData } from "../components/day-week-view";
import { useIsomorphicLayoutEffect } from "../hooks";
import { getClientRect, round, subtract } from "@weekwise/core";

export default function useAbsEventRect(
  rootRef: RefObject<HTMLDivElement | null>,
  /** The element the event is positioned in. */
  containerRef: RefObject<HTMLElement | null>,
  relativeRect: MeasuredEventData["rect"]
) {
  const [absEventRect, setAbsEventRect] = useState<MeasuredEventData["rect"] | null>(null);

  useIsomorphicLayoutEffect(() => {
    const rootEl = rootRef.current,
      parentEl = containerRef.current;

    if (rootEl && parentEl) {
      const { height, width, ...positions } = getClientRect(rootEl);
      const { left: x, top: y } = subtract(positions, getClientRect(parentEl));

      setAbsEventRect(
        // sometimes the values can be floating, so we need to round them
        round(relativeRect, { height, width, x, y })
      );
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [rootRef, containerRef, ...Object.values(relativeRect)]);

  return absEventRect;
}

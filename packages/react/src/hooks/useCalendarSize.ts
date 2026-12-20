import { useState, type RefObject } from "react";

import { getCalendarSize, type CalendarSize } from "@weekwise/core";

import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import useResizeObserver from "./useResizeObserver";

/**
 * Layout for the width of `ref`'s element, kept up to date as it is resized. `regular` on
 * the server and until the element is measured.
 */
export default function useCalendarSize(ref: RefObject<HTMLElement | null>): CalendarSize {
  const [size, setSize] = useState<CalendarSize>("regular");

  const observer = useResizeObserver(([entry]) => {
    if (!entry) return;
    const width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
    setSize(getCalendarSize(width));
  });

  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    // before the first paint, so the regular layout does not flash
    setSize(getCalendarSize(element.getBoundingClientRect().width));
    observer?.observe(element);
    return () => observer?.unobserve(element);
  }, [observer, ref]);

  return size;
}

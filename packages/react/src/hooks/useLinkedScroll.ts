import { useEffect, type RefObject } from "react";

import { linkHorizontalScroll } from "@weekwise/core";

type ElementRef = RefObject<Element | null>;

/**
 * Keeps the elements scrolled sideways together, whichever of them scrolls, while `enabled`. The third
 * is given only while it is in the page: one that comes later is scrolled with the others from then on.
 */
export default function useLinkedScroll(enabled: boolean, first: ElementRef, second: ElementRef, third?: ElementRef) {
  useEffect(() => {
    const elements = [first, second, third].map((ref) => ref?.current).filter((element) => !!element);
    return enabled ? linkHorizontalScroll(elements) : undefined;
  }, [enabled, first, second, third]);
}

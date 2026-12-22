import type { RefObject } from "react";

import { EventNavigator, type CalendarDate, type EventMap } from "@weekwise/core";

import useCurrentRef from "./useCurrentRef";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

/** Makes the events in `ref`'s element one stop of the Tab key, with the arrow keys between them. */
export default function useEventNavigation(
  ref: RefObject<HTMLElement | null>,
  eventMap: EventMap<unknown, CalendarDate>
): void {
  const eventMapRef = useCurrentRef(eventMap);

  useIsomorphicLayoutEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const navigator = new EventNavigator(
      root,
      (key) => eventMapRef.current.has(key) || eventMapRef.current.has(Number(key))
    );
    navigator.update();
    return () => navigator.disconnect();
  }, [ref, eventMapRef]);
}

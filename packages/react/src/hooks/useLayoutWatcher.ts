import type { RefObject } from "react";
import { flushSync } from "react-dom";

import type { LayoutWatcher, MeasureScheduler } from "@weekwise/core";

import useCurrentRef from "./useCurrentRef";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

/**
 * A measure the observers call for, with its state set at once: React would set it after the
 * paint, and a frame in the layout that called for another would flash.
 */
const beforePaint: MeasureScheduler = (measure) => flushSync(measure);

/**
 * Keeps a {@link LayoutWatcher} made by `watch` on `ref`'s element while it is mounted: it measures
 * before the first paint, then whenever the layout it watches changes. `watch` is read on mount.
 */
export default function useLayoutWatcher<T extends Element>(
  ref: RefObject<T | null>,
  watch: (element: T, schedule: MeasureScheduler) => LayoutWatcher
): void {
  const watchRef = useCurrentRef(watch);

  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const watcher = watchRef.current(element, beforePaint);
    watcher.update();
    return () => watcher.disconnect();
  }, [ref, watchRef]);
}

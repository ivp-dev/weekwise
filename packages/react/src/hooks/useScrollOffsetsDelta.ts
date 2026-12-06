import { useState } from "react";

import type { Coordinates } from "@weekwise/core";

import { defaultCoordinates, subtract } from "@weekwise/core";

/** How far the scroll offsets have moved since they were first known, e.g. since a drag started. */
export function useScrollOffsetsDelta(scrollOffsets: Coordinates) {
  const [initialScrollOffsets, setInitialScrollOffsets] = useState<Coordinates | null>(null);
  const hasScrollOffsets = scrollOffsets !== defaultCoordinates;

  // the first offsets known are the start; without offsets (the drag ended) start over
  let start = initialScrollOffsets;
  if (hasScrollOffsets && !start) {
    start = scrollOffsets;
    setInitialScrollOffsets(start);
  } else if (!hasScrollOffsets && start) {
    start = null;
    setInitialScrollOffsets(null);
  }

  return start ? subtract(scrollOffsets, start) : defaultCoordinates;
}

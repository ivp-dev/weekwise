import { useEffect, useRef, type DependencyList } from "react";

import { emptyArray } from "@weekwise/core";
import type { Coordinates } from "@weekwise/core";

import { defaultCoordinates, subtract } from "@weekwise/core";

export function useScrollOffsetsDelta(
  scrollOffsets: Coordinates,
  dependencies: DependencyList = emptyArray
) {
  const initialScrollOffsets = useRef<Coordinates | null>(null);

  useEffect(
    () => {
      initialScrollOffsets.current = null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    dependencies
  );

  useEffect(() => {
    const hasScrollOffsets = scrollOffsets !== defaultCoordinates;

    if (hasScrollOffsets && !initialScrollOffsets.current) {
      initialScrollOffsets.current = scrollOffsets;
    }

    if (!hasScrollOffsets && initialScrollOffsets.current) {
      initialScrollOffsets.current = null;
    }
  }, [scrollOffsets]);

  return initialScrollOffsets.current
    ? subtract(scrollOffsets, initialScrollOffsets.current)
    : defaultCoordinates;
}

import { useComputed, usePrevious } from "../hooks";
import type { Coordinates } from "@weekwise/core";

export enum ScrollDirection {
  Forward = 1,
  Backward = -1,
}

interface ScrollIntent {
  x: Record<ScrollDirection, boolean>;
  y: Record<ScrollDirection, boolean>;
}

const defaultScrollIntent: ScrollIntent = {
  x: { [ScrollDirection.Backward]: false, [ScrollDirection.Forward]: false },
  y: { [ScrollDirection.Backward]: false, [ScrollDirection.Forward]: false },
};

export default function useScrollIntent({
  delta,
  disabled,
}: {
  delta: Coordinates;
  disabled: boolean;
}): ScrollIntent {
  const previousDelta = usePrevious(delta);

  return useComputed<ScrollIntent>(
    (previousIntent) => {
      if (disabled || !previousDelta || !previousIntent) {
        // Reset scroll intent tracking when auto-scrolling is disabled
        return defaultScrollIntent;
      }

      const direction = {
        x: Math.sign(delta.x - previousDelta.x),
        y: Math.sign(delta.y - previousDelta.y),
      };

      // Keep track of the user intent to scroll in each direction for both axis
      return {
        x: {
          [ScrollDirection.Backward]:
            previousIntent.x[ScrollDirection.Backward] || direction.x === -1,
          [ScrollDirection.Forward]: previousIntent.x[ScrollDirection.Forward] || direction.x === 1,
        },
        y: {
          [ScrollDirection.Backward]:
            previousIntent.y[ScrollDirection.Backward] || direction.y === -1,
          [ScrollDirection.Forward]: previousIntent.y[ScrollDirection.Forward] || direction.y === 1,
        },
      };
    },
    [disabled, delta, previousDelta]
  );
}

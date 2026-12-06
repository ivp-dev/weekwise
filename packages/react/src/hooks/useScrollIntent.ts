import { useState } from "react";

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

/** Adds the directions of the move from `previousDelta` to `delta` to the intent. */
function accumulate(intent: ScrollIntent, previousDelta: Coordinates, delta: Coordinates): ScrollIntent {
  const direction = {
    x: Math.sign(delta.x - previousDelta.x),
    y: Math.sign(delta.y - previousDelta.y),
  };

  return {
    x: {
      [ScrollDirection.Backward]: intent.x[ScrollDirection.Backward] || direction.x === -1,
      [ScrollDirection.Forward]: intent.x[ScrollDirection.Forward] || direction.x === 1,
    },
    y: {
      [ScrollDirection.Backward]: intent.y[ScrollDirection.Backward] || direction.y === -1,
      [ScrollDirection.Forward]: intent.y[ScrollDirection.Forward] || direction.y === 1,
    },
  };
}

/** The directions the user has moved in on each axis since moving started: where they intend to scroll. */
export default function useScrollIntent({ delta, disabled }: { delta: Coordinates; disabled: boolean }): ScrollIntent {
  const [tracked, setTracked] = useState<{ delta: Coordinates; intent: ScrollIntent } | null>(null);

  if (disabled) {
    // reset the tracking while auto-scrolling is disabled
    if (tracked) setTracked(null);
    return defaultScrollIntent;
  }

  if (tracked?.delta === delta) return tracked.intent;

  const intent = tracked ? accumulate(tracked.intent, tracked.delta, delta) : defaultScrollIntent;
  setTracked({ delta, intent });
  return intent;
}

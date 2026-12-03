import { isDevEnvironment } from "@weekwise/core";
import type { Stable } from "./useEventCallback.types";

function assertNotCalled() {
  if (isDevEnvironment) {
    throw new Error("useEventCallback: Cannot call an event handler while rendering.");
  }
}

export function createStableCallback() {
  const stable: Stable<any> = {
    next: undefined,
    callback: assertNotCalled,
    trampoline: (...args: []) => stable.callback?.(...args),
    effect: () => {
      stable.callback = stable.next;
    },
  };
  return stable;
}

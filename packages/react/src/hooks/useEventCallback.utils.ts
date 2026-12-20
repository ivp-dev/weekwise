import { isDevEnvironment } from "@weekwise/core";
import type { AnyFunction, Stable } from "./useEventCallback.types";

function assertNotCalled() {
  if (isDevEnvironment) {
    throw new Error("useEventCallback: Cannot call an event handler while rendering.");
  }
}

export function createStableCallback<T extends AnyFunction>(): Stable<T> {
  const stable: Stable<T> = {
    next: undefined,
    callback: assertNotCalled as T,
    // calls whatever callback is current, with its arguments: a T for every T
    trampoline: ((...args: unknown[]) =>
      (stable.callback as ((...args: unknown[]) => unknown) | undefined)?.(...args)) as unknown as T,
    effect: () => {
      stable.callback = stable.next;
    },
  };
  return stable;
}

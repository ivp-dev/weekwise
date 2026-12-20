import { useInsertionEffect } from "react";

import useRefWithInit from "./useRefWithInit";
import type { AnyFunction } from "./useEventCallback.types";
import { createStableCallback } from "./useEventCallback.utils";

export default function useEventCallback<T extends AnyFunction>(callback: T | undefined): T {
  const stable = useRefWithInit(createStableCallback<T>).current;
  // oxlint-disable-next-line react-hooks/immutability
  stable.next = callback;
  useInsertionEffect(stable.effect);
  return stable.trampoline;
}

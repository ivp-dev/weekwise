import { useInsertionEffect } from "react";

import useRefWithInit from "./useRefWithInit";
import { createStableCallback } from "./useEventCallback.utils";

export default function useEventCallback<T extends (...args: any[]) => any>(callback: T | undefined): T {
  const stable = useRefWithInit(createStableCallback).current;
  // oxlint-disable-next-line react-hooks/immutability
  stable.next = callback;
  useInsertionEffect(stable.effect);
  return stable.trampoline;
}

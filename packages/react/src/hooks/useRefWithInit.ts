import { useRef } from "react";

const UNINITIALIZED: unknown = {};

/**
 * A React.useRef() that is initialized with a function. Note that it accepts an optional
 * initialization argument, so the initialization function doesn't need to be an inline closure.
 *
 * @usage
 *   const ref = useRefWithInit(sortColumns, columns)
 */
export default function useRefWithInit<T>(init: () => T): { readonly current: T };
export default function useRefWithInit<T, U>(init: (arg: U) => T, initArg: U): { readonly current: T };
export default function useRefWithInit<T>(
  init: (arg?: unknown) => unknown,
  initArg?: unknown
): { readonly current: T } {
  const ref = useRef<unknown>(UNINITIALIZED);

  // lazy initialization, once: the pattern React documents for useRef
  // oxlint-disable-next-line react/refs
  if (ref.current === UNINITIALIZED) {
    // oxlint-disable-next-line react/refs
    ref.current = init(initArg);
  }

  return ref as { readonly current: T };
}

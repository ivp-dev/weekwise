import { useCallback, useRef, useState } from "react";

/**
 * State for rendering plus a ref to the same value for event handlers: the ref changes
 * at once, so handlers that run before the next render (pointer moves during a drag)
 * see the latest value.
 */
export default function useStateRef<T>(
  initialValue: T
): [value: T, setValue: (next: T) => void, ref: { readonly current: T }] {
  const [value, setState] = useState(initialValue);
  const ref = useRef(initialValue);

  const setValue = useCallback((next: T) => {
    ref.current = next;
    setState(next);
  }, []);

  return [value, setValue, ref];
}

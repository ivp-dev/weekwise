import { useRef } from "react";

import { shallowEqual } from "@weekwise/core";

/**
 * `value`, or the object of an earlier render while its fields are the same: effects that depend
 * on a value made anew on every render run only when it changes.
 */
export default function useShallowStable<T>(value: T): T {
  const ref = useRef(value);
  // the stable object is kept between renders, as useCurrentRef keeps the latest value
  // oxlint-disable-next-line react/refs
  if (!shallowEqual(ref.current, value)) ref.current = value;
  // oxlint-disable-next-line react/refs
  return ref.current;
}

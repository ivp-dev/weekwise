import { useRef } from "react";

export default function useCurrentRef<T>(value: T): { readonly current: T } {
  const currentRef = useRef(value);
  // the point of the hook: callbacks read the latest value without being made anew
  // oxlint-disable-next-line react/refs
  currentRef.current = value;

  return currentRef;
}

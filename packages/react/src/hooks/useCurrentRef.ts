import { useRef } from "react";

export default function useCurrentRef<T>(value: T): { readonly current: T } {
  const currentRef = useRef(value);
  currentRef.current = value;

  return currentRef;
}

import type { Ref } from "react";

const toFnRef = <T>(ref?: Ref<T | null> | null) =>
  !ref || typeof ref === "function"
    ? ref
    : (value: T | null) => {
        (ref as { current: T | null }).current = value;
      };

export default function mergeRefs<T>(...refs: (Ref<T | null> | null | undefined)[]): Ref<T> {
  return (value: T | null) => {
    refs.forEach((ref) => {
      toFnRef(ref)?.(value);
    });
  };
}

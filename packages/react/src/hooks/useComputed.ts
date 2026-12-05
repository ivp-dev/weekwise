import { useMemo, useRef, type DependencyList } from "react";

import useCurrentRef from "./useCurrentRef";

export default function useComputed<T>(cb: (prevValue: T | undefined) => T, deps: DependencyList) {
  const valueRef = useRef<T>(undefined);
  const cbRef = useCurrentRef(cb);

  return useMemo(
    () => {
      const newValue = cbRef.current(valueRef.current);
      valueRef.current = newValue;

      return newValue;
    },
    // cbRef can be ignored because it will never change
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
    deps
  );
}

import { useEffect, useMemo } from "react";

import useCurrentRef from "./useCurrentRef";

/**
 * Returns a new MutationObserver instance.
 * If `MutationObserver` is undefined in the execution environment, returns `undefined`.
 */
export function useMutationObserver(cb: MutationCallback, disabled = false) {
  const cbRef = useCurrentRef(cb);

  const mutationObserver = useMemo(() => {
    if (disabled || typeof window === "undefined" || typeof window.MutationObserver === "undefined") {
      return undefined;
    }

    const { MutationObserver } = window;
    // the latest callback, not the one the observer was made with; read when the observer calls
    // oxlint-disable-next-line react/refs
    return new MutationObserver((records, observer) => cbRef.current(records, observer));
  }, [cbRef, disabled]);

  useEffect(() => {
    return () => mutationObserver?.disconnect();
  }, [mutationObserver]);

  return mutationObserver;
}

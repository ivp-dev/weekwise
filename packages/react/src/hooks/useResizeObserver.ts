import { useEffect, useMemo } from "react";

import useCurrentRef from "./useCurrentRef";

/**
 * Returns a new ResizeObserver instance bound to the `onResize` callback.
 * If `ResizeObserver` is undefined in the execution environment, returns `undefined`.
 */
export default function useResizeObserver(cb: ResizeObserverCallback, disabled = false) {
  const cbRef = useCurrentRef(cb);
  const resizeObserver = useMemo(() => {
    if (disabled || typeof window === "undefined" || typeof window.ResizeObserver === "undefined") {
      return undefined;
    }
    const { ResizeObserver } = window;

    // the latest callback, not the one the observer was made with; read when the observer calls
    // oxlint-disable-next-line react/refs
    return new ResizeObserver((entries, observer) => cbRef.current(entries, observer));
  }, [cbRef, disabled]);

  useEffect(() => {
    return () => resizeObserver?.disconnect();
  }, [resizeObserver]);

  return resizeObserver;
}

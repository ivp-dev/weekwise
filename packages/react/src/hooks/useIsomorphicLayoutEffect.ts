import { useEffect, useLayoutEffect } from "react";

const isBrowser = typeof window !== "undefined";

/**
 * `useLayoutEffect` that falls back to `useEffect` during server-side
 * rendering to avoid the React SSR warning.
 */
export const useIsomorphicLayoutEffect = isBrowser ? useLayoutEffect : useEffect;

export default useIsomorphicLayoutEffect;

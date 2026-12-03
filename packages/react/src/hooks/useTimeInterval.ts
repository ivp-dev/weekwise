import { useEffect, useRef } from "react";

import useCurrentRef from "./useCurrentRef";

export default function useTimeInterval(callback: () => void, interval: number, isActive = true) {
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const callbackRef = useCurrentRef(callback);

  useEffect(() => {
    if (isActive) {
      // Get the current time
      const now = new Date();
      // Calculate how many milliseconds have passed in the current hour
      const timePassed = (now.getMinutes() * 60 + now.getSeconds()) * 1000;

      // Calculate the delay until the next 'n' minute mark
      const delay = interval - (timePassed % interval);

      timerRef.current = setTimeout(() => {
        callbackRef.current();
        timerRef.current = setInterval(callbackRef.current, interval);
      }, delay);

      callbackRef.current();
    }
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [callbackRef, interval, isActive]);
}

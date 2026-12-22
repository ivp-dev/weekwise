import { useState } from "react";

import useTimeInterval from "./useTimeInterval";

/**
 * The time of the last tick of a clock, every minute by default. Null until mounted: the server (or
 * a static prerender) ran at a different time, so reading it during the first render would make the
 * hydrating render differ from the server HTML.
 */
export default function useMinute(isActive = true, interval = 1000 * 60): number | null {
  const [tick, setTick] = useState<number | null>(null);

  useTimeInterval(() => setTick(Date.now()), interval, isActive);

  return tick;
}

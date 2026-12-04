import { useMemo, useState } from "react";

import { getNowOffset } from "@weekwise/core";

import { useCalendarDateUtils } from "../date-localization";
import { useTimeInterval } from "../hooks";

import { useCalendarContext } from "../contexts/CalendarContext";

/** Minutes from the timeline's start to now, and whether now is outside it. */
export default function useTimeOffset(isActive = true, interval = 1000 * 60): [number, boolean] {
  const { hideMinMaxTime, hourMin, hourMax } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  // Starts unset and ticks after mount: the server (or a static prerender) ran at a
  // different time, so computing it during the first render would make the hydrating
  // render differ from the server HTML.
  const [tick, setTick] = useState<number | null>(null);

  useTimeInterval(() => setTick(Date.now()), interval, isActive);

  // every minute, and at once for another adapter (time zone) or other hours
  return useMemo<[number, boolean]>(
    () => (tick === null ? [0, true] : getNowOffset(dateUtils, { hourMin, hourMax, hideMinMaxTime })),
    [tick, dateUtils, hourMin, hourMax, hideMinMaxTime]
  );
}

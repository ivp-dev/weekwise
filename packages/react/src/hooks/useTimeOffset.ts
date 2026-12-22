import { useMemo } from "react";

import { getNowOffset } from "@weekwise/core";

import { useCalendarDateUtils } from "../date-localization";
import { useCalendarContext } from "../contexts/CalendarContext";

import useMinute from "./useMinute";

/** Minutes from the timeline's start to now, and whether now is outside it. */
export default function useTimeOffset(isActive = true, interval = 1000 * 60): [number, boolean] {
  const { hideMinMaxTime, hourMin, hourMax } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  const tick = useMinute(isActive, interval);

  // every minute, and at once for another adapter (time zone) or other hours
  return useMemo<[number, boolean]>(
    () => (tick === null ? [0, true] : getNowOffset(dateUtils, { hourMin, hourMax, hideMinMaxTime })),
    [tick, dateUtils, hourMin, hourMax, hideMinMaxTime]
  );
}

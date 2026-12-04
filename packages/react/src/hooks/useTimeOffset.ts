import { useState } from "react";

import { getNowOffset } from "@weekwise/core";

import { useCalendarDateUtils } from "../date-localization";
import { useTimeInterval } from "../hooks";

import { useCalendarContext } from "../contexts/CalendarContext";

export default function useTimeOffset(isActive = true, interval = 1000 * 60): [number, boolean] {
  const { hideMinMaxTime, hourMin, hourMax } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  const calculateOffset = (): [number, boolean] =>
    getNowOffset(dateUtils, { hourMin, hourMax, hideMinMaxTime });

  // Starts hidden and is computed after mount: the server (or a static
  // prerender) ran at a different time, so computing it during render would
  // make the hydrating render differ from the server HTML.
  const [offset, updateOffset] = useState<[number, boolean]>([0, true]);

  useTimeInterval(() => updateOffset(calculateOffset()), interval, isActive);

  return offset;
}

import { useState } from "react";

import { getNowOffset } from "@weekwise/core";

import { useDateUtils } from "../date-localization";
import { useTimeInterval } from "../hooks";

import { useCalendarContext } from "../contexts/CalendarContext";

export default function useTimeOffset(isActive = true, interval = 1000 * 60): [number, boolean] {
  const { hideMinMaxTime, hourMin, hourMax } = useCalendarContext();
  const dateUtils = useDateUtils();

  const calculateOffset = (): [number, boolean] =>
    getNowOffset(dateUtils, { hourMin, hourMax, hideMinMaxTime });

  const [offset, updateOffset] = useState<[number, boolean]>(() => {
    if (isActive) {
      return calculateOffset();
    }
    return [-0, true];
  });

  useTimeInterval(() => updateOffset(calculateOffset()), interval, isActive);

  return offset;
}

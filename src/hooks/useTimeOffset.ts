import { useState } from "react";

import { useDateUtils } from "../date-localization";
import { useTimeInterval } from "../hooks";

import { useCalendarContext } from "../contexts/CalendarContext";

export default function useTimeOffset(isActive = true, interval = 1000 * 60): [number, boolean] {
  const { hideMinMaxTime, hourMin, hourMax } = useCalendarContext();
  const { getNow } = useDateUtils();

  const calculateOffset = (): [number, boolean] => {
    // Get the current date and time
    const startFrom = getNow();
    if (hideMinMaxTime) {
      startFrom.setHours(hourMin, 0, 0, 0);
    } else {
      startFrom.setHours(0, 0, 0, 0);
    }
    // Calculate the difference in minutes from the start time
    const minutesFromStart = Math.floor((getNow().getTime() - startFrom.getTime()) / (1000 * 60));

    // Prevent offset from going out of available counts of minutes between hourMin and hourMax
    const offset = Math.min(minutesFromStart, (hourMax - hourMin) * 60);

    return [offset, offset >= (hourMax - hourMin) * 60];
  };

  const [offset, updateOffset] = useState<[number, boolean]>(() => {
    if (isActive) {
      return calculateOffset();
    }
    return [-0, true];
  });

  useTimeInterval(() => updateOffset(calculateOffset()), interval, isActive);

  return offset;
}

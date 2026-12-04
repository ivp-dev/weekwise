import type { CalendarDate } from "@weekwise/core";
import { useState } from "react";

import { useCalendarDateUtils } from "../date-localization";
import { useIsomorphicLayoutEffect } from "../hooks";

import { useCalendarContext } from "../contexts/CalendarContext";
import { useDayWeekViewContext } from "../contexts/DayWeekViewContext";
import type { MeasuredEventData } from "../components/day-week-view";

export default function useCanResizeEvent(
  eventDate: CalendarDate,
  absRect: MeasuredEventData["rect"] | null
) {
  const [canResize, setCanResize] = useState(true);
  const { preventOutBoundsChanges } = useCalendarContext();
  const { isBefore, isToday } = useCalendarDateUtils();
  const { getTimeFrame } = useDayWeekViewContext();

  useIsomorphicLayoutEffect(() => {
    // if preventOutBoundsChanges false then we can resize every event
    if (!absRect || !preventOutBoundsChanges) {
      return;
    }

    // if event is before today and not today then we can't resize
    if (isBefore(eventDate) && !isToday(eventDate)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCanResize(false);
    } else if (isToday(eventDate)) {
      // if is today then check if event is in time frame,
      // between current time and and of the day
      const { height, y } = absRect;
      const bottomRect = height + y;
      const [bottomEdge, topEdge] = getTimeFrame(eventDate);
      setCanResize(bottomRect > bottomEdge && y < topEdge);
    }
  }, [eventDate, absRect, getTimeFrame, preventOutBoundsChanges, isBefore, isToday]);

  return canResize;
}

import { canResizeInTimeFrame, type CalendarDate, type EventData } from "@weekwise/core";

import { useCalendarDateUtils } from "../date-localization";

import { useCalendarContext } from "../contexts/CalendarContext";

/** Whether an event (the whole one, not a day's part of it) can be resized. */
export default function useCanResizeEvent(event: EventData<unknown, CalendarDate>) {
  const { preventOutBoundsChanges, hourMin, hourMax, hideMinMaxTime } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  // without the limit every event can be resized
  if (!preventOutBoundsChanges) return true;
  // with it, one that does not start on a past day and lies in working hours on some day it covers
  return canResizeInTimeFrame(dateUtils, event, { hourMin, hourMax, hideMinMaxTime });
}

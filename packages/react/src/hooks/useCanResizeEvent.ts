import { isPastDay, type CalendarDate, type EventData } from "@weekwise/core";

import { useCalendarDateUtils } from "../date-localization";

import { useCalendarContext } from "../contexts/CalendarContext";
import { useDayWeekViewContext } from "../contexts/DayWeekViewContext";

/** Whether an event (the whole one, not a day's part of it) can be resized. */
export default function useCanResizeEvent(event: EventData<unknown, CalendarDate>) {
  const { preventOutBoundsChanges } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const { getTimeFrame } = useDayWeekViewContext();

  // without the limit every event can be resized
  if (!preventOutBoundsChanges) return true;
  // an event that starts in a past day cannot, one in a future day can
  if (isPastDay(dateUtils, event.date)) return false;
  if (!dateUtils.isToday(event.date)) return true;

  // today: only an event that ends after the current time and starts inside the time frame
  // (in timeline minutes, as the event's start and duration)
  const [top, bottom] = getTimeFrame(event.date);
  return event.start + event.duration > top && event.start < bottom;
}

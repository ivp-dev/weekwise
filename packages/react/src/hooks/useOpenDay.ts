import { getDayTarget, type CalendarDate, type CalendarView } from "@weekwise/core";

import { useCalendarContext } from "../contexts/CalendarContext";
import useEventCallback from "./useEventCallback";

/**
 * Opens a date of `fromView` in a view of a shorter period: the day view, else the week view,
 * else the month view, whichever the calendar offers. Undefined when it offers none of them.
 */
export default function useOpenDay(fromView: CalendarView) {
  const { views, changeView, changeViewValue } = useCalendarContext();
  const target = getDayTarget(views, fromView);

  const openDay = useEventCallback((date: CalendarDate) => {
    if (!target) return;
    changeView(target);
    changeViewValue(date, target);
  });

  return target ? openDay : undefined;
}

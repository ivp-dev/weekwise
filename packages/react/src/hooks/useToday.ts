import { useEffect, useState } from "react";

import type { CalendarDate, DateAdapter } from "@weekwise/core";

import { useCalendarDateUtils } from "../date-localization";

const startOfToday = (dateUtils: DateAdapter<CalendarDate>) => dateUtils.toMillis(dateUtils.getToday());

/**
 * Start of today as a timestamp. Changes at midnight, so components that
 * depend on it (today's column, the now line, past-day limits) re-render
 * when the date rolls over, and with the adapter: in another time zone
 * today may already be another day.
 */
export default function useToday(): number {
  const dateUtils = useCalendarDateUtils();
  const [state, setState] = useState(() => ({ dateUtils, today: startOfToday(dateUtils) }));

  // another adapter (time zone): its today at once, not at the old zone's midnight
  let current = state;
  if (state.dateUtils !== dateUtils) {
    current = { dateUtils, today: startOfToday(dateUtils) };
    setState(current);
  }
  const { today } = current;

  useEffect(() => {
    // the next midnight in the adapter's time zone
    const nextMidnight = dateUtils.toMillis(dateUtils.addDays(dateUtils.fromMillis(today), 1));
    const delay = Math.max(nextMidnight - Date.now(), 0) + 1000;
    const timer = setTimeout(() => setState({ dateUtils, today: startOfToday(dateUtils) }), delay);
    return () => clearTimeout(timer);
  }, [dateUtils, today]);

  return today;
}

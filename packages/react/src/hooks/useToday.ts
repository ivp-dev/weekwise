import { useEffect, useState } from "react";

import { useCalendarDateUtils } from "../date-localization";

/**
 * Start of today as a timestamp. Changes at midnight, so components that
 * depend on it (today's column, the now line, past-day limits) re-render
 * when the date rolls over.
 */
export default function useToday(): number {
  const { getToday, addDays, toMillis, fromMillis } = useCalendarDateUtils();
  const [today, setToday] = useState(() => toMillis(getToday()));

  useEffect(() => {
    // the next midnight in the adapter's time zone
    const nextMidnight = toMillis(addDays(fromMillis(today), 1));
    const delay = Math.max(nextMidnight - Date.now(), 0) + 1000;
    const timer = setTimeout(() => setToday(toMillis(getToday())), delay);
    return () => clearTimeout(timer);
  }, [addDays, fromMillis, getToday, toMillis, today]);

  return today;
}

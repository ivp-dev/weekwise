import { useEffect, useState } from "react";

import { useDateUtils } from "../date-localization";

/**
 * Start of today as a timestamp. Changes at midnight, so components that
 * depend on it (today's column, the now line, past-day limits) re-render
 * when the date rolls over.
 */
export default function useToday(): number {
  const { getToday } = useDateUtils();
  const [today, setToday] = useState(() => getToday().getTime());

  useEffect(() => {
    const nextMidnight = new Date(today);
    nextMidnight.setDate(nextMidnight.getDate() + 1);
    const delay = Math.max(nextMidnight.getTime() - Date.now(), 0) + 1000;
    const timer = setTimeout(() => setToday(getToday().getTime()), delay);
    return () => clearTimeout(timer);
  }, [getToday, today]);

  return today;
}

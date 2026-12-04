import { useContext } from "react";

import type { CalendarDate, DateAdapter } from "@weekwise/core";

import DateLocalizationContext from "./DateLocalizationContext";

/**
 * The adapter given to `DateLocalizationProvider`. `TDate` is its date type: `Date` unless
 * the adapter works with another one, e.g. `useDateUtils<Temporal.ZonedDateTime>()`.
 */
export default function useDateUtils<TDate = Date>(): DateAdapter<TDate> {
  const context = useContext(DateLocalizationContext);

  if (!context) {
    throw new Error("DateLocalizationContext is required");
  }

  return context as unknown as DateAdapter<TDate>;
}

/** The adapter for the calendar's own components, which never look inside a date. */
export function useCalendarDateUtils(): DateAdapter<CalendarDate> {
  return useDateUtils<CalendarDate>();
}

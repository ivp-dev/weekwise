import { createContext, useContext } from "react";

import type { CalendarContextValue } from "../Calendar.types";
import { isDevEnvironment } from "@weekwise/core";

/**
 * DatePicker context.
 */
const CalendarContext = createContext<CalendarContextValue | undefined>(undefined);

if (isDevEnvironment) {
  CalendarContext.displayName = "CalendarContext";
}

export default CalendarContext;

export function useCalendarContext() {
  const context = useContext(CalendarContext);

  if (!context) {
    throw new Error("CalendarContext is required");
  }

  return context;
}

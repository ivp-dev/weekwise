import { createContext } from "react";

import { isDevEnvironment } from "@weekwise/core";

import type { CalendarDate, DateAdapter } from "@weekwise/core";

/**
 * DateLocalization context: the adapter, whatever its date type (read it with `useDateUtils<TDate>()`).
 */
const DateLocalizationContext = createContext<DateAdapter<CalendarDate> | undefined>(undefined);

if (isDevEnvironment) {
  DateLocalizationContext.displayName = "DateLocalizationContext";
}

export default DateLocalizationContext;

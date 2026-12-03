import { createContext } from "react";

import { isDevEnvironment } from "@weekwise/core";

import type { DateAdapter } from "@weekwise/core";

/**
 * DateLocalization context.
 */
const DateLocalizationContext = createContext<DateAdapter | undefined>(undefined);

if (isDevEnvironment) {
  DateLocalizationContext.displayName = "DateLocalizationContext";
}

export default DateLocalizationContext;

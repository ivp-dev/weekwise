import { createContext } from "react";

import { isDevEnvironment } from "../env";

import type DateLocalizationAdapter from "./DateLocalizationAdapter";

/**
 * DateLocalization context.
 */
const DateLocalizationContext = createContext<DateLocalizationAdapter | undefined>(undefined);

if (isDevEnvironment) {
  DateLocalizationContext.displayName = "DateLocalizationContext";
}

export default DateLocalizationContext;

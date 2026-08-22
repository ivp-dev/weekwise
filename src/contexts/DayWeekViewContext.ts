import { createContext, useContext } from "react";

import type { DayWeekViewContextValue } from "../Calendar.types";
import { isDevEnvironment } from "../env";

/**
 * DropTarget context.
 */
const DayWeekViewContext = createContext<DayWeekViewContextValue | undefined>(undefined);

if (isDevEnvironment) {
  DayWeekViewContext.displayName = "DayWeekViewContext";
}

export default DayWeekViewContext;

export function useDayWeekViewContext() {
  const context = useContext(DayWeekViewContext);

  if (!context) {
    throw new Error("DayWeekViewContext is required");
  }

  return context;
}

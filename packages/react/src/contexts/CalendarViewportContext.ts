import { createContext, useContext } from "react";
import type { RefObject } from "react";

import { isDevEnvironment } from "@weekwise/core";

/**
 * Provides the calendar viewport element used to portal
 * drag overlays and position absolute transforms relative to.
 */
export type CalendarViewportContextValue = {
  viewportRef: RefObject<HTMLDivElement | null>;
};

const CalendarViewportContext = createContext<CalendarViewportContextValue | undefined>(undefined);

if (isDevEnvironment) {
  CalendarViewportContext.displayName = "CalendarViewportContext";
}

export default CalendarViewportContext;

export function useCalendarViewportContext() {
  const context = useContext(CalendarViewportContext);

  if (!context) {
    throw new Error("CalendarViewportContext is required");
  }

  return context;
}

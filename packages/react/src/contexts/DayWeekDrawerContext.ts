import { createContext, useContext } from "react";
import type { RefObject } from "react";

import { isDevEnvironment } from "@weekwise/core";

/** The day column an event of the day/week view is drawn in. */
export type DayWeekDrawerContextValue = {
  /** The whole column: what an event resized in it is bounded by. */
  drawerRef: RefObject<HTMLDivElement | null>;
  /** The events' container, which their positions are relative to. */
  containerRef: RefObject<HTMLDivElement | null>;
};

const DayWeekDrawerContext = createContext<DayWeekDrawerContextValue | undefined>(undefined);

if (isDevEnvironment) {
  DayWeekDrawerContext.displayName = "DayWeekDrawerContext";
}

export default DayWeekDrawerContext;

export function useDayWeekDrawerContext() {
  const context = useContext(DayWeekDrawerContext);

  if (!context) {
    throw new Error("DayWeekDrawerContext is required: render the event inside a DayWeekDrawer");
  }

  return context;
}

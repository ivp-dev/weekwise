import type { DayViewOptions } from "@weekwise/core";

import type { DayViewDefinition } from "../types";
import { renderDayWeekView } from "./dayWeek";

/** The day view, for the `views` of `createCalendarBase`. */
export function dayView(options: DayViewOptions = {}): DayViewDefinition {
  return { name: "day", options, render: renderDayWeekView };
}

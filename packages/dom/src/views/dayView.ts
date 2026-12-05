import type { DayWeekViewOptions } from "@weekwise/core";

import type { DayViewDefinition } from "../types";
import { renderDayWeekView } from "./dayWeek";

/** The day view, for the `views` of `createCalendarBase`. */
export function dayView(options: DayWeekViewOptions = {}): DayViewDefinition {
  return { name: "day", options, render: renderDayWeekView };
}

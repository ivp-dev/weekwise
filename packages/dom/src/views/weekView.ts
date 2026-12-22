import type { WeekViewOptions } from "@weekwise/core";

import type { WeekViewDefinition } from "../types";
import { renderDayWeekView } from "./dayWeek";

/** The week view, for the `views` of `createCalendarBase`. */
export function weekView(options: WeekViewOptions = {}): WeekViewDefinition {
  return { name: "week", options, render: renderDayWeekView };
}

import type { DayWeekViewOptions } from "@weekwise/core";

import TimelineView from "../components/timeline-view";
import type { WeekViewDefinition } from "./types";

/** The week view, for the `views` of `CalendarBase`. */
export function weekView(options: DayWeekViewOptions = {}): WeekViewDefinition {
  return { name: "week", options, component: TimelineView };
}

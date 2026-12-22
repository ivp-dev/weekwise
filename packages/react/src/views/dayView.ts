import type { DayViewOptions } from "@weekwise/core";

import TimelineView from "../components/timeline-view";
import type { DayViewDefinition } from "./types";

/** The day view, for the `views` of `CalendarBase`. */
export function dayView(options: DayViewOptions = {}): DayViewDefinition {
  return { name: "day", options, component: TimelineView };
}

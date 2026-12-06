import type { YearViewDefinition, YearViewOptions } from "../types";
import { renderYearView } from "./year";

/**
 * The year view, for the `views` of `createCalendarBase`: the twelve months, a dot on each day with
 * events. A clicked day opens in the day view, else the week view, else the month view; a month's
 * name opens the month view. `renderDay` draws a day's mark in place of the dot, and gets your
 * event type as `monthView()`'s does.
 */
export function yearView<TValue, TDate = Date>(
  options: YearViewOptions<TValue, TDate> = {}
): YearViewDefinition<TValue, TDate> {
  return { name: "year", options, render: renderYearView };
}

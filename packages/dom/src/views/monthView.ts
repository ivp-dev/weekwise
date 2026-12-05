import type { MonthViewDefinition, MonthViewOptions } from "../types";
import { renderMonthView } from "./month";

/**
 * The month view, for the `views` of `createCalendarBase`. `renderDay` gets your event type when
 * the calendar is given it, `createCalendarBase<Event>(…)`: TypeScript does not infer it from
 * `items` there. Views made apart from the calendar take it from `CalendarBaseViews<Event>` or
 * `monthView<Event>()`.
 */
export function monthView<TValue, TDate = Date>(
  options: MonthViewOptions<TValue, TDate> = {}
): MonthViewDefinition<TValue, TDate> {
  return { name: "month", options, render: renderMonthView };
}

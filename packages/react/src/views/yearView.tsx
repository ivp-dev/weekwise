import type { YearViewOptions } from "../Calendar.types";
import YearView from "../components/year-view";
import type { YearViewProps } from "../components/year-view";

import type { YearViewDefinition } from "./types";

/** The year view, from its options; its dates are opaque CalendarDates inside the calendar. */
function YearViewOfOptions({ options }: { options: Pick<YearViewProps, "renderDay" | "onDayClick"> }) {
  return <YearView renderDay={options.renderDay} onDayClick={options.onDayClick} />;
}

/**
 * The year view, for the `views` of `CalendarBase`: the twelve months, a dot on each day with
 * events. A clicked day opens in the day view, else the week view, else the month view; a month's
 * name opens the month view. `renderDay` draws a day's mark in place of the dot, and gets your
 * event type as `monthView()`'s does.
 */
export function yearView<TValue, TDate = Date>(
  options: YearViewOptions<TValue, TDate> = {}
): YearViewDefinition<TValue, TDate> {
  return { name: "year", options, component: YearViewOfOptions };
}

import type { MonthViewOptions } from "../Calendar.types";
import MonthView from "../components/month-view";
import type { MonthViewProps } from "../components/month-view";

import type { MonthViewDefinition } from "./types";

/** The month view, from its options; its dates are opaque CalendarDates inside the calendar. */
function MonthViewOfOptions({ options }: { options: Pick<MonthViewProps, "renderDay" | "onDayClick"> }) {
  return <MonthView renderDay={options.renderDay} onDayClick={options.onDayClick} />;
}

/**
 * The month view, for the `views` of `CalendarBase`. `renderDay` gets your event type when the
 * calendar is given it, `<CalendarBase<Event> …>`: TypeScript does not infer it from `items` there.
 * Views made apart from the calendar take it from `CalendarBaseViews<Event>` or
 * `monthView<Event>()`.
 */
export function monthView<TValue, TDate = Date>(
  options: MonthViewOptions<TValue, TDate> = {}
): MonthViewDefinition<TValue, TDate> {
  return {
    name: "month",
    options,
    component: MonthViewOfOptions,
  };
}

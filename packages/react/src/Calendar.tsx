import { forwardRef } from "react";
import type { ForwardedRef, ReactElement } from "react";

import CalendarBase from "./CalendarBase";
import type { CalendarProps } from "./Calendar.types";
import { agendaView, dayView, monthView, weekView, yearView } from "./views";

/**
 * The calendar, with the day, week, month, year and agenda views; `views` gives them options. To offer
 * only some views, and have only their code in your bundle, use `CalendarBase`.
 * Dates in its props and callbacks are of the adapter's type (`TDate`).
 */
function CalendarWithRef<TValue, TDate = Date>(
  { views, ...props }: CalendarProps<TValue, TDate>,
  ref: ForwardedRef<HTMLDivElement>
) {
  return (
    <CalendarBase<TValue, TDate>
      {...props}
      ref={ref}
      views={{
        day: dayView(views?.day),
        week: weekView(views?.week),
        month: monthView(views?.month),
        year: yearView(views?.year),
        agenda: agendaView(views?.agenda),
      }}
    />
  );
}

/** Through `forwardRef`, as `CalendarBase`: React 18 does not pass `ref` as a prop. */
const Calendar = forwardRef(CalendarWithRef) as <TValue, TDate = Date>(
  props: CalendarProps<TValue, TDate>
) => ReactElement;

export default Calendar;

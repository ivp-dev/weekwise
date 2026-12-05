import CalendarBase from "./CalendarBase";
import type { CalendarProps } from "./Calendar.types";
import { dayView, monthView, weekView } from "./views";

/**
 * The calendar, with the day, week and month views; `views` gives them options. To offer only
 * some views, and have only their code in your bundle, use `CalendarBase`.
 * Dates in its props and callbacks are of the adapter's type (`TDate`).
 */
export default function Calendar<TValue, TDate = Date>({ views, ...props }: CalendarProps<TValue, TDate>) {
  return (
    <CalendarBase<TValue, TDate>
      {...props}
      views={{
        day: dayView(views?.day),
        week: weekView(views?.week),
        month: monthView(views?.month),
      }}
    />
  );
}

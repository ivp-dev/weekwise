import { dayView, monthView, weekView, yearView } from "@weekwise/react";
import { action, events, Demo, EditableCalendarBase } from "./shared";

/**
 * `CalendarBase` with the views you import: only the code of week and month is in the bundle.
 */
export const WeekAndMonth = () => (
  <Demo>
    <EditableCalendarBase
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
      views={{
        week: weekView({ timeStep: 30 }),
        month: monthView({
          renderDay: (_date, dayItems) =>
            dayItems.length > 0 ? `${dayItems.length} event${dayItems.length > 1 ? "s" : ""}` : null,
          onDayClick: action("onDayClick"),
        }),
      }}
    />
  </Demo>
);

/** `CalendarBase` with day and week only: the month view's code stays out of the bundle. */
export const DayAndWeek = () => (
  <Demo>
    <EditableCalendarBase
      defaultView="day"
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
      views={{ day: dayView(), week: weekView() }}
    />
  </Demo>
);

/** A single view: the view switch is hidden. */
export const MonthOnly = () => (
  <Demo>
    <EditableCalendarBase
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
      views={{ month: monthView() }}
    />
  </Demo>
);

/**
 * Every view with the year: a dot marks a day with events, a clicked day opens in the day view and
 * a month's name in the month view.
 */
export const WithYear = () => (
  <Demo>
    <EditableCalendarBase
      defaultView="year"
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
      views={{ day: dayView(), week: weekView(), month: monthView(), year: yearView() }}
    />
  </Demo>
);

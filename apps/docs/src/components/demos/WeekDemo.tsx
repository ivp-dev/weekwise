import { DateLocalizationProvider, type CalendarView } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";

const adapter = new DateFnsAdapter();

/** An editable calendar with the date-fns adapter: the demo of most pages. */
export default function WeekDemo({ view = "week", height = 560 }: { view?: CalendarView; height?: number }) {
  return (
    <DateLocalizationProvider adapter={adapter}>
      <DemoCalendar defaultView={view} scrollable style={{ height }} />
    </DateLocalizationProvider>
  );
}

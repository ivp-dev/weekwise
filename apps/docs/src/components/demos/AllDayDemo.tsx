import { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { day, sampleEvents, type DemoEvent } from "./events";

const adapter = new DateFnsAdapter();

/** The sample week with a holiday, a trip and a conference in the row of all-day events. */
function allDayEvents(): DemoEvent[] {
  return [
    ...sampleEvents(),
    { id: "a1", title: "Public holiday", start: day(-1), end: day(0), color: "green", allDay: true },
    { id: "a2", title: "Team offsite", start: day(1), end: day(3), color: "violet", allDay: true },
    { id: "a3", title: "Conference", start: day(0), end: day(2), color: "blue", allDay: true },
  ];
}

/** All-day events in a row above the timeline: drag them, stretch them, drop them on the timeline. */
export default function AllDayDemo() {
  return (
    <DateLocalizationProvider adapter={adapter}>
      <DemoCalendar initialEvents={allDayEvents()} eventAllDayResolver={(event) => event.allDay ?? false} />
    </DateLocalizationProvider>
  );
}

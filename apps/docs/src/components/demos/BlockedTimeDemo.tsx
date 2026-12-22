import { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";

const adapter = new DateFnsAdapter();

const hours = { hideMinMaxTime: true };

const isWeekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6;

/** Working hours only, and no events on weekends. */
export default function BlockedTimeDemo() {
  return (
    <DateLocalizationProvider adapter={adapter}>
      <DemoCalendar
        timeFrame={{ hourMin: 8, hourMax: 18 }}
        views={{ day: hours, week: hours }}
        getIsDayDisabled={isWeekend}
      />
    </DateLocalizationProvider>
  );
}

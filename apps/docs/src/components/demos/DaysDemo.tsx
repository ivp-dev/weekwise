import { useState } from "react";

import { DateLocalizationProvider, type WeekDay } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";
import { at, day, sampleEvents, type DemoEvent } from "./events";

const adapter = new DateFnsAdapter();

const WEEKEND: WeekDay[] = [0, 6];

/** The sample week and a trip from the next Friday to Monday. */
function eventsWithTrip(): DemoEvent[] {
  const toFriday = (5 - at(0, 0).getDay() + 7) % 7;
  return [
    ...sampleEvents(),
    { id: "trip", title: "Trip", start: day(toFriday), end: day(toFriday + 4), color: "violet", allDay: true },
  ];
}

/** Some days in a row in place of the week, with or without weekends. */
export default function DaysDemo() {
  const [days, setDays] = useState(3);
  const [isWeekendHidden, setIsWeekendHidden] = useState(true);

  return (
    <>
      <DemoControls>
        <label>
          Shows{" "}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={0}>the week</option>
            <option value={2}>2 days</option>
            <option value={3}>3 days</option>
            <option value={4}>4 days</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={isWeekendHidden} onChange={(e) => setIsWeekendHidden(e.target.checked)} />{" "}
          Hide weekends
        </label>
      </DemoControls>
      <DateLocalizationProvider adapter={adapter}>
        <DemoCalendar
          initialEvents={eventsWithTrip()}
          eventAllDayResolver={(event) => event.allDay ?? false}
          views={{ week: { days: days || undefined } }}
          hiddenDays={isWeekendHidden ? WEEKEND : undefined}
          scrollable
          style={{ height: 520 }}
        />
      </DateLocalizationProvider>
    </>
  );
}

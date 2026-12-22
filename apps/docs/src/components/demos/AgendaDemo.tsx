import { useState } from "react";

import { DateLocalizationProvider, type AgendaPeriod } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";
import { at, day, sampleEvents, type DemoEvent } from "./events";

const adapter = new DateFnsAdapter();

/** The sample week, a trip after it and planning once a week. */
function agendaEvents(): DemoEvent[] {
  return [
    ...sampleEvents(),
    { id: "trip", title: "Trip", start: day(3), end: day(6), color: "violet", allDay: true },
    {
      id: "planning",
      title: "Planning",
      start: at(-28, 10),
      end: at(-28, 11),
      color: "blue",
      rule: { frequency: "weekly" },
    },
  ];
}

/** The agenda of a month or a week, with or without its empty days. */
export default function AgendaDemo() {
  const [period, setPeriod] = useState<AgendaPeriod>("month");
  const [emptyDays, setEmptyDays] = useState(false);

  return (
    <>
      <DemoControls>
        <label>
          Lists{" "}
          <select value={period} onChange={(e) => setPeriod(e.target.value === "week" ? "week" : "month")}>
            <option value="month">a month</option>
            <option value="week">a week</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={emptyDays} onChange={(e) => setEmptyDays(e.target.checked)} /> Empty days
        </label>
      </DemoControls>
      <DateLocalizationProvider adapter={adapter}>
        <DemoCalendar
          initialEvents={agendaEvents()}
          eventAllDayResolver={(event) => event.allDay ?? false}
          eventRecurrenceResolver={(event) => event.rule}
          defaultView="agenda"
          views={{ agenda: { period, emptyDays } }}
          scrollable
          style={{ height: 520 }}
        />
      </DateLocalizationProvider>
    </>
  );
}

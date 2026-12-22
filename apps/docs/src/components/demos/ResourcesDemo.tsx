import { useState } from "react";

import {
  DateLocalizationProvider,
  type CalendarResource,
  type CalendarView,
  type ResourceOrder,
} from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";
import { at, day, type DemoEvent } from "./events";

const adapter = new DateFnsAdapter();

const RESOURCES: CalendarResource[] = [
  { id: "anna", title: "Anna" },
  { id: "boris", title: "Boris" },
  { id: "vera", title: "Vera" },
  { id: "room-2", title: "Room 2" },
];

/** A day of a clinic: an event of three at once, one of nobody yet, and an all-day one. */
function clinicEvents(): DemoEvent[] {
  return [
    { id: "r1", title: "Check-up", start: at(0, 9), end: at(0, 10), color: "blue", resources: ["anna"] },
    { id: "r2", title: "X-ray", start: at(0, 9, 30), end: at(0, 10, 30), color: "green", resources: ["boris"] },
    {
      id: "r3",
      title: "Planning",
      start: at(0, 11),
      end: at(0, 12),
      color: "violet",
      resources: ["anna", "boris", "room-2"],
    },
    { id: "r4", title: "Massage", start: at(0, 13), end: at(0, 14, 30), color: "rose", resources: ["vera"] },
    { id: "r5", title: "Call back", start: at(0, 10), end: at(0, 10, 45), color: "amber" },
    { id: "r6", title: "Consultation", start: at(1, 10), end: at(1, 11), color: "blue", resources: ["boris"] },
    { id: "r7", title: "On duty", start: day(0), end: day(1), color: "green", allDay: true, resources: ["vera"] },
  ];
}

/** A column for each person and room; in the week, in either order. */
export default function ResourcesDemo() {
  const [view, setView] = useState<CalendarView>("day");
  const [order, setOrder] = useState<ResourceOrder>("byDay");

  return (
    <>
      {view === "week" && (
        <DemoControls>
          <label>
            Columns of the week{" "}
            <select value={order} onChange={(e) => setOrder(e.target.value as ResourceOrder)}>
              <option value="byDay">By day</option>
              <option value="byResource">By resource</option>
            </select>
          </label>
        </DemoControls>
      )}
      <DateLocalizationProvider adapter={adapter}>
        <DemoCalendar
          view={view}
          onChangeView={setView}
          initialEvents={clinicEvents()}
          eventAllDayResolver={(event) => event.allDay ?? false}
          resources={RESOURCES}
          eventResourceResolver={(event) => event.resources}
          views={{ day: { resources: true }, week: { resources: order } }}
          scrollable
          style={{ height: 560 }}
        />
      </DateLocalizationProvider>
    </>
  );
}

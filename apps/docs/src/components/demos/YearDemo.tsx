import { useState } from "react";

import { CalendarBase, DateLocalizationProvider, dayView, monthView, weekView, yearView } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import "@weekwise/react/styles.css";

import { EventCard } from "./DemoCalendar";
import { yearEvents, type DemoEvent } from "./events";

const adapter = new DateFnsAdapter();

const views = { day: dayView(), week: weekView(), month: monthView<DemoEvent>(), year: yearView<DemoEvent>() };

/** `CalendarBase` with every view, opened on the year: a clicked day opens in the day view. */
export default function YearDemo({ height = 640 }: { height?: number }) {
  const [items, setItems] = useState(yearEvents);

  return (
    <DateLocalizationProvider adapter={adapter}>
      <CalendarBase<DemoEvent>
        defaultView="year"
        scrollable
        style={{ height }}
        items={items}
        views={views}
        eventKeyResolver={(item) => item.id}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        onEventChange={(item, start, end) => {
          setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end } : e)));
        }}
        renderEvent={(item, view, part) => <EventCard item={item} view={view} part={part} />}
      />
    </DateLocalizationProvider>
  );
}

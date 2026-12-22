import { useEffect, useRef, useState } from "react";

import {
  Calendar,
  DateLocalizationProvider,
  excludeOccurrence,
  moveRecurrence,
  splitRecurrence,
  type EventOccurrence,
} from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import "@weekwise/react/styles.css";

import { EventCard } from "./DemoCalendar";
import { at, day, scrollToHour, type DemoEvent } from "./events";

const adapter = new DateFnsAdapter();

type Scope = "this" | "following" | "all";

/** A standup every weekday, a 1:1 every other week, gym ten mornings but one, a monthly review and payday. */
function recurringEvents(): DemoEvent[] {
  return [
    {
      id: "standup",
      title: "Standup",
      start: at(-14, 9),
      end: at(-14, 9, 30),
      color: "blue",
      rule: { frequency: "weekly", weekDays: [1, 2, 3, 4, 5] },
    },
    {
      id: "one-on-one",
      title: "1:1",
      start: at(-14, 14),
      end: at(-14, 15),
      color: "violet",
      rule: { frequency: "weekly", interval: 2 },
    },
    {
      id: "gym",
      title: "Gym",
      start: at(-3, 7),
      end: at(-3, 8),
      color: "green",
      rule: { frequency: "daily", count: 10, exclude: [at(0, 7)] },
    },
    {
      id: "review",
      title: "Monthly review",
      start: at(-1, 16),
      end: at(-1, 17),
      color: "amber",
      // the last such weekday of every month: the event's own day of the week
      rule: { frequency: "monthly", weekOfMonth: -1 },
    },
    {
      id: "payday",
      title: "Payday",
      start: day(2),
      end: day(3),
      color: "rose",
      allDay: true,
      rule: { frequency: "monthly" },
    },
  ];
}

/**
 * Recurring events, changed as the select says: this occurrence alone, it and the following
 * ones, or the whole series.
 */
export default function RecurringDemo() {
  const [items, setItems] = useState(recurringEvents);
  const [scope, setScope] = useState<Scope>("this");
  const nextId = useRef(1);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (rootRef.current) scrollToHour(rootRef.current, 7);
  }, []);

  /** `change` is the occurrence's new start and end, or null to delete it. */
  function changeSeries(item: DemoEvent, occurrence: EventOccurrence, change: { start: Date; end: Date } | null) {
    const rule = item.rule;
    if (!rule) return;
    const id = `${item.id}-${nextId.current++}`;
    setItems((prev) =>
      prev.flatMap((event) => {
        if (event.id !== item.id) return [event];
        if (scope === "all" || (scope === "following" && occurrence.index === 0)) {
          if (!change) return [];
          const shift = change.start.getTime() - occurrence.start.getTime();
          const length = change.end.getTime() - change.start.getTime();
          const start = new Date(event.start.getTime() + shift);
          const end = new Date(start.getTime() + length);
          return [{ ...event, start, end, rule: moveRecurrence(adapter, rule, occurrence.start, change.start) }];
        }
        if (scope === "this") {
          const series = { ...event, rule: excludeOccurrence(rule, occurrence.start) };
          return change ? [series, { ...event, ...change, id, rule: undefined }] : [series];
        }
        const { before, after } = splitRecurrence(adapter, rule, occurrence);
        const series = { ...event, rule: before };
        return change ? [series, { ...event, ...change, id, rule: after }] : [series];
      })
    );
  }

  return (
    <DateLocalizationProvider adapter={adapter}>
      <label style={{ display: "inline-flex", gap: 8, alignItems: "center", marginBottom: 12, fontSize: 14 }}>
        Change
        <select value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
          <option value="this">this event</option>
          <option value="following">this and following events</option>
          <option value="all">all events</option>
        </select>
      </label>
      <Calendar
        ref={rootRef}
        items={items}
        eventKeyResolver={(item) => item.id}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventAllDayResolver={(item) => item.allDay ?? false}
        eventRecurrenceResolver={(item) => item.rule}
        onEventChange={(item, start, end, { allDay, occurrence }) => {
          if (occurrence) changeSeries(item, occurrence, { start, end });
          else setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end, allDay } : e)));
        }}
        onEventDelete={(item, occurrence) => {
          if (occurrence) changeSeries(item, occurrence, null);
          else setItems((prev) => prev.filter((e) => e.id !== item.id));
        }}
        renderEvent={(item, view, part) => <EventCard item={item} view={view} part={part} />}
      />
    </DateLocalizationProvider>
  );
}

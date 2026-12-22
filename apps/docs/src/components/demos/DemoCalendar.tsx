import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

import { Calendar, useDateUtils, type EventPart } from "@weekwise/react";
import "@weekwise/react/styles.css";

import { COLORS, sampleEvents, scrollToHour, type DemoEvent, type EventColor } from "./events";

const COLOR_NAMES = Object.keys(COLORS) as EventColor[];

const ellipsis: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

export function EventCard({ item, view, part }: { item: DemoEvent; view: string; part: EventPart }): ReactNode {
  const color = COLORS[item.color];
  // the adapter's zone and locale, as the grid: a browser-zone format is off in the time zone demo
  const { format } = useDateUtils();

  // moved or resized: where it would be; an occurrence of a recurring event: its own start, the
  // series' length
  const start = part.preview?.start ?? part.occurrence?.start ?? item.start;
  const end = part.preview?.end ?? new Date(start.getTime() + item.end.getTime() - item.start.getTime());
  const title = (
    <>
      {part.occurrence && (
        <span aria-label="Repeats" title="Repeats" style={{ marginRight: 4 }}>
          ↻
        </span>
      )}
      {item.title}
    </>
  );

  // the calendar's card in the event's colors: a bar, a line of the month or the agenda, a block of the timeline
  const colors = {
    "--ww-event-bg": color.background,
    "--ww-event-border": color.border,
    "--ww-event-text": color.text,
    "--ww-event-dot": color.dot,
  } as CSSProperties;
  if (part.allDay || view === "month" || view === "agenda") {
    return (
      <div className="ww-event-card" style={colors}>
        {title}
      </div>
    );
  }

  return (
    <div className="ww-event-card" style={colors}>
      <div style={ellipsis}>{title}</div>
      <div style={{ ...ellipsis, fontWeight: 400, opacity: 0.8 }}>
        {format(start, "timeShort")} – {format(end, "timeShort")}
      </div>
    </div>
  );
}

export type DemoCalendarProps = Omit<
  ComponentProps<typeof Calendar<DemoEvent>>,
  "items" | "renderEvent" | "eventTimeFrameResolver" | "eventKeyResolver"
> & {
  initialEvents?: DemoEvent[];
  /** Which of its events it shows; all of them without it. */
  isShown?: (item: DemoEvent) => boolean;
  /** Gets the calendar's element: a state setter, or another function that stays the same. */
  onElement?: (element: HTMLDivElement | null) => void;
};

/** A calendar that keeps its own events: drag, resize and draw new ones. */
export function DemoCalendar({ initialEvents, isShown, onElement, ...props }: DemoCalendarProps) {
  const [items, setItems] = useState(() => initialEvents ?? sampleEvents());
  const nextId = useRef(items.length + 1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const setRoot = useCallback(
    (element: HTMLDivElement | null) => {
      rootRef.current = element;
      onElement?.(element);
    },
    [onElement]
  );

  // the agenda opens at today by itself
  const opensAtHour = props.defaultView !== "agenda";
  useEffect(() => {
    if (rootRef.current && opensAtHour) {
      scrollToHour(rootRef.current);
    }
  }, [opensAtHour]);

  return (
    <Calendar
      {...props}
      ref={setRoot}
      items={isShown ? items.filter(isShown) : items}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      onEventChange={(item, start, end, { allDay, resources }) => {
        setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end, allDay, resources } : e)));
      }}
      onEventCreate={(start, end, { allDay, resources }) => {
        const id = String(nextId.current++);
        const color = COLOR_NAMES[Number(id) % COLOR_NAMES.length] ?? "blue";
        setItems((prev) => [...prev, { id, title: "New event", start, end, color, allDay, resources }]);
      }}
      renderEvent={(item, view, part) => <EventCard item={item} view={view} part={part} />}
    />
  );
}

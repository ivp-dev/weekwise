import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

import { Calendar, useDateUtils, type EventPart } from "@weekwise/react";
import "@weekwise/react/styles.css";

import { COLORS, sampleEvents, scrollToHour, type DemoEvent, type EventColor } from "./events";

const COLOR_NAMES = Object.keys(COLORS) as EventColor[];

const ellipsis: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

/** Rounded where the event starts and ends, flat and dashed where it continues into another day. */
function cardEdges({ isStart, isEnd }: EventPart): CSSProperties {
  const top = isStart ? 8 : 0;
  const bottom = isEnd ? 8 : 0;
  return {
    borderRadius: `${top}px ${top}px ${bottom}px ${bottom}px`,
    borderTopStyle: isStart ? "solid" : "dashed",
    borderBottomStyle: isEnd ? "solid" : "dashed",
  };
}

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

  // a bar in the row of all-day events, or in the month: its colour is the calendar's
  if (part.allDay) {
    return <span style={{ ...ellipsis, display: "block" }}>{title}</span>;
  }

  if (view === "month") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 6, color: "light-dark(#18181b, #f4f4f5)" }}>
        <span style={{ flex: "none", width: 8, height: 8, borderRadius: "50%", background: color.dot }} />
        <span style={{ ...ellipsis, fontWeight: 600 }}>{title}</span>
      </div>
    );
  }

  return (
    <div
      style={{
        boxSizing: "border-box",
        height: "100%",
        padding: "4px 8px",
        border: `1px solid ${color.border}`,
        ...cardEdges(part),
        background: color.background,
        color: color.text,
        fontSize: 12,
        lineHeight: "16px",
        overflow: "hidden",
      }}
    >
      <div style={{ ...ellipsis, fontWeight: 600 }}>{title}</div>
      <div style={{ ...ellipsis, opacity: 0.8 }}>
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

  useEffect(() => {
    if (rootRef.current) {
      scrollToHour(rootRef.current);
    }
  }, []);

  return (
    <Calendar
      {...props}
      ref={setRoot}
      items={isShown ? items.filter(isShown) : items}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      onEventChange={(item, start, end, { allDay }) => {
        setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end, allDay } : e)));
      }}
      onEventCreate={(start, end, { allDay }) => {
        const id = String(nextId.current++);
        const color = COLOR_NAMES[Number(id) % COLOR_NAMES.length] ?? "blue";
        setItems((prev) => [...prev, { id, title: "New event", start, end, color, allDay }]);
      }}
      renderEvent={(item, view, part) => <EventCard item={item} view={view} part={part} />}
    />
  );
}

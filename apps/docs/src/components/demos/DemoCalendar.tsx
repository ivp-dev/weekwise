import { useEffect, useRef, useState } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

import { Calendar, type EventPart } from "@weekwise/react";
import "@weekwise/react/styles.css";

import { COLORS, sampleEvents, scrollToHour, type DemoEvent, type EventColor } from "./events";

const COLOR_NAMES = Object.keys(COLORS) as EventColor[];

const ellipsis: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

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

  if (view === "month") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#18181b" }}>
        <span style={{ flex: "none", width: 8, height: 8, borderRadius: "50%", background: color.dot }} />
        <span style={{ ...ellipsis, fontWeight: 600 }}>{item.title}</span>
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
      <div style={{ ...ellipsis, fontWeight: 600 }}>{item.title}</div>
      <div style={{ ...ellipsis, opacity: 0.8 }}>
        {timeFormat.format(item.start)} – {timeFormat.format(item.end)}
      </div>
    </div>
  );
}

export type DemoCalendarProps = Omit<
  ComponentProps<typeof Calendar<DemoEvent>>,
  "items" | "children" | "eventTimeFrameResolver" | "eventKeyResolver"
> & {
  initialEvents?: DemoEvent[];
};

/** A calendar that keeps its own events: drag, resize and draw new ones. */
export function DemoCalendar({ initialEvents, ...props }: DemoCalendarProps) {
  const [items, setItems] = useState(() => initialEvents ?? sampleEvents());
  const nextId = useRef(items.length + 1);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (rootRef.current) {
      scrollToHour(rootRef.current);
    }
  }, []);

  return (
    <Calendar
      {...props}
      ref={rootRef}
      items={items}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      onEventChange={(item, start, end) => {
        setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end } : e)));
      }}
      onEventCreate={(start, end) => {
        const id = String(nextId.current++);
        const color = COLOR_NAMES[Number(id) % COLOR_NAMES.length] ?? "blue";
        setItems((prev) => [...prev, { id, title: "New event", start, end, color }]);
      }}
    >
      {(item, view, part) => <EventCard item={item} view={view} part={part} />}
    </Calendar>
  );
}

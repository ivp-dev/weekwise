import { useRef, useState } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

import storyStyles from "./Calendar.stories.module.css";

import Calendar from "../Calendar";
import CalendarBase from "../CalendarBase";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DateLocalizationProvider } from "../date-localization";
import type { CalendarView, EventChangeKind, EventPart } from "../Calendar.types";

/**
 * Story with Ladle controls. Typed locally: importing `@ladle/react` pulls its untyped-for-us
 * .tsx sources into the typecheck.
 */
export type Story<TArgs> = ((args: TArgs) => ReactNode) & {
  args?: Partial<TArgs>;
  argTypes?: Partial<Record<keyof TArgs, { options?: unknown[]; control?: { type: string; [key: string]: unknown } }>>;
};

/** Logs calendar callbacks to the browser console. */
export function action(name: string) {
  return (...args: unknown[]) => console.info(`[weekwise] ${name}`, ...args);
}

export const COLORS = {
  blue: { background: "#eef0ff", border: "#dadffb", dot: "#6366f1", text: "#3730a3" },
  green: { background: "#e3f5f1", border: "#c9eae2", dot: "#14b8a6", text: "#115e59" },
  amber: { background: "#fff3df", border: "#f8e2bc", dot: "#f59e0b", text: "#8a3b0b" },
  rose: { background: "#fdebee", border: "#f8d3da", dot: "#f43f5e", text: "#9f1239" },
  violet: { background: "#f3eeff", border: "#e4dafb", dot: "#8b5cf6", text: "#5b21b6" },
};

export type EventColor = keyof typeof COLORS;

export const COLOR_NAMES = Object.keys(COLORS) as EventColor[];

export type Event = { id: string; title: string; start: Date; end: Date; color: EventColor; allDay?: boolean };

export const events: Event[] = [
  {
    id: "1",
    title: "Morning standup",
    start: new Date(2024, 4, 13, 9),
    end: new Date(2024, 4, 13, 9, 30),
    color: "blue",
  },
  {
    id: "2",
    title: "Design review",
    start: new Date(2024, 4, 14, 11),
    end: new Date(2024, 4, 14, 12),
    color: "violet",
  },
  { id: "3", title: "Lunch", start: new Date(2024, 4, 15, 12), end: new Date(2024, 4, 15, 13), color: "green" },
  {
    id: "4",
    title: "Client call",
    start: new Date(2024, 4, 16, 15),
    end: new Date(2024, 4, 16, 15, 45),
    color: "rose",
  },
  { id: "5", title: "Retro", start: new Date(2024, 4, 17, 10), end: new Date(2024, 4, 17, 11), color: "amber" },
];

/** All-day events around the week of 13 May 2024: three lanes, two of them across its edges. */
export const allDayEvents: Event[] = [
  {
    id: "a1",
    title: "Conference",
    start: new Date(2024, 4, 10),
    end: new Date(2024, 4, 15),
    color: "blue",
    allDay: true,
  },
  {
    id: "a2",
    title: "Code freeze",
    start: new Date(2024, 4, 14),
    end: new Date(2024, 4, 18),
    color: "violet",
    allDay: true,
  },
  {
    id: "a3",
    title: "Team offsite",
    start: new Date(2024, 4, 15),
    end: new Date(2024, 4, 18),
    color: "green",
    allDay: true,
  },
  { id: "a4", title: "On call", start: new Date(2024, 4, 16), end: new Date(2024, 4, 19), color: "rose", allDay: true },
  { id: "a5", title: "Trip", start: new Date(2024, 4, 18), end: new Date(2024, 4, 22), color: "amber", allDay: true },
  { id: "a6", title: "Holiday", start: new Date(2024, 4, 19), end: new Date(2024, 4, 20), color: "blue", allDay: true },
];

export function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export const deleteButtonStyle: CSSProperties = {
  flex: "none",
  border: 0,
  background: "none",
  color: "inherit",
  cursor: "pointer",
  padding: 0,
  fontSize: 14,
  lineHeight: 1,
  opacity: 0.6,
};

export const ellipsisStyle: CSSProperties = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

/** Edges of a card: rounded where the event starts and ends, flat and dashed at midnight. */
export function cardEdges({ isStart, isEnd }: EventPart, radius = 8): CSSProperties {
  return {
    borderRadius: `${isStart ? radius : 0}px ${isStart ? radius : 0}px ${isEnd ? radius : 0}px ${isEnd ? radius : 0}px`,
    borderTopStyle: isStart ? "solid" : "dashed",
    borderBottomStyle: isEnd ? "solid" : "dashed",
  };
}

export function Demo({ children }: { children: ReactNode }) {
  return (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>{children}</div>
    </DateLocalizationProvider>
  );
}

export type EditableCalendarProps = Omit<
  ComponentProps<typeof Calendar<Event>>,
  "items" | "renderEvent" | "eventTimeFrameResolver" | "eventKeyResolver"
> & {
  initialEvents?: Event[];
  /** Replaces the default event content. */
  renderEvent?: (item: Event, view: CalendarView, part: EventPart) => ReactNode;
};

export type EditableCalendarBaseProps = Omit<
  ComponentProps<typeof CalendarBase<Event>>,
  "items" | "renderEvent" | "eventTimeFrameResolver" | "eventKeyResolver"
> & {
  initialEvents?: Event[];
};

export const NO_EVENTS: Event[] = [];

/**
 * Events in local state, and the calendar props that edit them:
 * - double click an empty slot to add an event
 * - drag or resize an event to update its time
 * - double click an event title to rename it, click × to delete it
 */
export function useEditableEvents(
  initialEvents: Event[],
  renderEvent?: (item: Event, view: CalendarView, part: EventPart) => ReactNode
) {
  const [items, setItems] = useState(initialEvents);
  const nextId = useRef(initialEvents.length + 1);

  function createEvent(start: Date, end: Date, { allDay }: EventChangeKind) {
    action("onEventCreate")({ start, end, allDay });
    const id = String(nextId.current++);
    const color = COLOR_NAMES[(Number(id) - 1) % COLOR_NAMES.length];
    setItems((prev) => [...prev, { id, title: `New event ${id}`, start, end, color, allDay }]);
  }

  function changeEvent(item: Event, start: Date, end: Date, { allDay }: EventChangeKind) {
    action("onEventChange")({ item, start, end, allDay });
    setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end, allDay } : e)));
  }

  function editEvent(item: Event) {
    action("onEventEdit")(item);
    const title = window.prompt("Event title", item.title);
    if (title) {
      setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, title } : e)));
    }
  }

  function deleteEvent(item: Event) {
    action("onEventDelete")(item);
    setItems((prev) => prev.filter((e) => e.id !== item.id));
  }

  return {
    items,
    eventTimeFrameResolver: (item: Event) => ({ start: item.start, end: item.end }),
    eventKeyResolver: (item: Event) => item.id,
    onEventCreate: createEvent,
    onEventChange: changeEvent,
    onEventEdit: editEvent,
    onEventDelete: deleteEvent,
    renderEvent: (item: Event, view: CalendarView, part: EventPart) => {
      if (renderEvent) {
        return renderEvent(item, view, part);
      }

      const color = COLORS[item.color];

      const title = (
        <span
          style={{ ...ellipsisStyle, flex: 1, fontWeight: 600 }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            editEvent(item);
          }}
        >
          {item.title}
        </span>
      );

      const deleteButton = (
        <button
          type="button"
          aria-label={`Delete ${item.title}`}
          draggable={false}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            deleteEvent(item);
          }}
          style={deleteButtonStyle}
        >
          ×
        </button>
      );

      // an all-day event: the calendar draws its bar, the content is the title alone
      if (part.allDay) {
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            {title}
            {deleteButton}
          </div>
        );
      }

      if (view === "month") {
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#18181b" }}>
            <span
              style={{
                flex: "none",
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: color.dot,
              }}
            />
            {title}
            {deleteButton}
          </div>
        );
      }

      return (
        <div
          className={storyStyles.card}
          style={{
            borderStyle: "solid",
            borderColor: color.border,
            ...cardEdges(part),
            background: color.background,
            color: color.text,
          }}
        >
          <div className={storyStyles.card__head}>
            {title}
            {deleteButton}
          </div>
          <div className={storyStyles.card__time}>
            {formatTime(item.start)} – {formatTime(item.end)}
          </div>
        </div>
      );
    },
  };
}

/** `Calendar` with the events of {@link useEditableEvents}. */
export function EditableCalendar({ initialEvents = NO_EVENTS, renderEvent, ...props }: EditableCalendarProps) {
  const editable = useEditableEvents(initialEvents, renderEvent);
  return (
    <Calendar
      onChangeView={action("onChangeView")}
      onChangeViewValue={action("onChangeViewValue")}
      {...props}
      {...editable}
    />
  );
}

/** `CalendarBase` with the events of {@link useEditableEvents}: give it the views to offer. */
export function EditableCalendarBase({ initialEvents = NO_EVENTS, ...props }: EditableCalendarBaseProps) {
  const editable = useEditableEvents(initialEvents);
  return (
    <CalendarBase
      onChangeView={action("onChangeView")}
      onChangeViewValue={action("onChangeViewValue")}
      {...props}
      {...editable}
    />
  );
}

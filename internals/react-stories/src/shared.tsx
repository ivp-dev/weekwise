import { useRef, useState } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

import storyStyles from "./Calendar.stories.module.css";

import { Calendar, CalendarBase } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { excludeOccurrence, moveRecurrence, splitRecurrence } from "@weekwise/core";

import {
  DateLocalizationProvider,
  type CalendarResource,
  type CalendarView,
  type EventChangeKind,
  type EventOccurrence,
  type EventPart,
  type Recurrence,
  type ResourceKey,
} from "@weekwise/react";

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

export type Event = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  color: EventColor;
  allDay?: boolean;
  /** How it repeats, if it does. */
  rule?: Recurrence;
  /** The people and the room it belongs to. */
  resources?: ResourceKey[];
};

/** What a change to one occurrence of a recurring event changes. */
export type SeriesScope = "this" | "following" | "all";

const seriesAdapter = new DateFnsAdapter();

/**
 * The start and end of the part shown: where it would be while it is moved or resized, else an
 * occurrence's own, else the event's.
 */
export function occurrenceTimes(item: Event, part: EventPart): { start: Date; end: Date } {
  if (part.preview) return part.preview;
  if (!part.occurrence) return { start: item.start, end: item.end };
  const start = part.occurrence.start;
  return { start, end: new Date(start.getTime() + item.end.getTime() - item.start.getTime()) };
}

/** Around a weekend, Friday to Monday: an event and a trip across it, a night and a day of it. */
export const weekendEvents: Event[] = [
  { id: "w1", title: "Review", start: new Date(2024, 4, 17, 10), end: new Date(2024, 4, 17, 11), color: "blue" },
  { id: "w2", title: "Trip", start: new Date(2024, 4, 17), end: new Date(2024, 4, 21), color: "violet", allDay: true },
  { id: "w3", title: "Migration", start: new Date(2024, 4, 17, 13), end: new Date(2024, 4, 20, 8), color: "amber" },
  { id: "w4", title: "Hike", start: new Date(2024, 4, 18, 10), end: new Date(2024, 4, 18, 14), color: "green" },
];

/** Around Wednesday 15 May 2024: past days, a night, a trip of four days and a weekly planning. */
export const agendaEvents: Event[] = (
  [
    ["Dentist", [3, 11], [3, 12], "rose"],
    ["Workshop", [8, 14], [8, 16], "amber"],
    ["Client call", [15, 9, 30], [15, 10, 30], "blue"],
    ["Design review", [15, 14], [15, 15], "green"],
    ["Night shift", [16, 22], [17, 6], "amber"],
    ["Trip", [20], [24], "violet", true],
    ["Interview", [21, 14], [21, 15, 30], "rose"],
    ["Demo", [30, 16], [30, 17], "green"],
    ["Planning", [6, 10], [6, 11], "blue", false, { frequency: "weekly" }],
  ] satisfies [string, number[], number[], EventColor, boolean?, Recurrence?][]
).map(([title, start, end, color, allDay, rule], idx) => {
  const at = ([day = 1, hour = 0, minute = 0]: number[]) => new Date(2024, 4, day, hour, minute);
  return { id: `a${idx + 1}`, title, start: at(start), end: at(end), color, allDay, rule };
});

export const resources: CalendarResource[] = [
  { id: "anna", title: "Anna" },
  { id: "boris", title: "Boris" },
  { id: "vera", title: "Vera" },
  { id: "room", title: "Room 2" },
];

/** Of a clinic on Wednesday: one of three at once, one of nobody yet, one across midnight. */
export const resourceEvents: Event[] = (
  [
    ["Check-up", [15, 9], [15, 10], "blue", ["anna"]],
    ["Planning", [15, 11], [15, 12], "violet", ["anna", "boris", "room"]],
    ["X-ray", [15, 9, 30], [15, 10, 30], "green", ["boris"]],
    ["Massage", [15, 13], [15, 14, 30], "rose", ["vera"]],
    ["Call back", [15, 15], [15, 15, 30], "amber"],
    ["Night shift", [15, 22], [16, 6], "rose", ["vera"]],
    ["Holiday", [15], [17], "rose", ["vera"], true],
    ["On duty", [15], [16], "blue", ["anna"], true],
  ] satisfies [string, number[], number[], EventColor, ResourceKey[]?, boolean?][]
).map(([title, start, end, color, of, allDay], idx) => {
  const at = ([day = 1, hour = 0, minute = 0]: number[]) => new Date(2024, 4, day, hour, minute);
  return { id: `r${idx + 1}`, title, start: at(start), end: at(end), color, resources: of, allDay };
});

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
/** Recurring events of the week of 13 May 2024, started before it. */
export const recurringEvents: Event[] = [
  {
    id: "r1",
    title: "Standup",
    start: new Date(2024, 4, 6, 9),
    end: new Date(2024, 4, 6, 9, 30),
    color: "blue",
    rule: { frequency: "weekly", weekDays: [1, 2, 3, 4, 5] },
  },
  {
    id: "r2",
    title: "1:1 with Ana",
    start: new Date(2024, 3, 30, 14),
    end: new Date(2024, 3, 30, 15),
    color: "violet",
    rule: { frequency: "weekly", interval: 2 },
  },
  {
    id: "r3",
    title: "Gym",
    start: new Date(2024, 4, 13, 7),
    end: new Date(2024, 4, 13, 8),
    color: "green",
    rule: { frequency: "daily", count: 10, exclude: [new Date(2024, 4, 15, 7)] },
  },
  {
    id: "r4",
    title: "Monthly review",
    start: new Date(2024, 3, 26, 16),
    end: new Date(2024, 3, 26, 17),
    color: "amber",
    rule: { frequency: "monthly", weekOfMonth: -1, weekDay: 5 },
  },
  {
    id: "r5",
    title: "Payday",
    start: new Date(2024, 3, 15),
    end: new Date(2024, 3, 16),
    color: "rose",
    allDay: true,
    rule: { frequency: "monthly" },
  },
];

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

export const ellipsisStyle: CSSProperties = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

/** Edges of a card: rounded where the event starts and ends, flat and dashed at midnight. */
export function cardEdges({ isStart, isEnd }: Pick<EventPart, "isStart" | "isEnd">, radius = 8): CSSProperties {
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
  /** What a change to one occurrence of a recurring event changes. */
  seriesScope?: SeriesScope;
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
 * - double click an event (or Enter on it) to rename it; Delete, Backspace or the button deletes it
 */
export function useEditableEvents(
  initialEvents: Event[],
  renderEvent?: (item: Event, view: CalendarView, part: EventPart) => ReactNode,
  scope: SeriesScope = "this"
) {
  const [items, setItems] = useState(initialEvents);
  const nextId = useRef(initialEvents.length + 1);

  /**
   * Changes one occurrence of a recurring event, by `scope`: the occurrence alone leaves the
   * series as an event of its own, the following ones start a new series from it, all of them
   * move the series. `change` is the occurrence's new start and end, or null to delete it.
   */
  function changeSeries(
    item: Event,
    occurrence: EventOccurrence,
    change: { start: Date; end: Date; allDay?: boolean } | null
  ) {
    const rule = item.rule;
    if (!rule) return;
    const id = String(nextId.current++);
    const shift = (date: Date) =>
      new Date(date.getTime() + (change ? change.start.getTime() - occurrence.start.getTime() : 0));
    setItems((prev) =>
      prev.flatMap((e) => {
        if (e.id !== item.id) return [e];
        const whole = scope === "all" || (scope === "following" && occurrence.index === 0);
        if (whole) {
          if (!change) return [];
          const length = change.end.getTime() - change.start.getTime();
          const start = shift(e.start);
          return [
            {
              ...e,
              start,
              end: new Date(start.getTime() + length),
              allDay: change.allDay ?? e.allDay,
              // its excluded dates and days of the week move with it
              rule: moveRecurrence(seriesAdapter, rule, occurrence.start, change.start),
            },
          ];
        }
        if (scope === "this") {
          const series = { ...e, rule: excludeOccurrence(rule, occurrence.start) };
          return change ? [series, { ...e, id, rule: undefined, ...change }] : [series];
        }
        const { before, after } = splitRecurrence(seriesAdapter, rule, occurrence);
        const series = { ...e, rule: before };
        return change ? [series, { ...e, id, ...change, rule: after }] : [series];
      })
    );
  }

  function createEvent(start: Date, end: Date, { allDay, resources }: EventChangeKind, title?: string) {
    action("onEventCreate")({ start, end, allDay, resources });
    const id = String(nextId.current++);
    const color = COLOR_NAMES[(Number(id) - 1) % COLOR_NAMES.length];
    setItems((prev) => [...prev, { id, title: title ?? `New event ${id}`, start, end, color, allDay, resources }]);
  }

  function changeEvent(item: Event, start: Date, end: Date, { allDay, occurrence, resources }: EventChangeKind) {
    action("onEventChange")({ item, start, end, allDay, occurrence, resources });
    if (occurrence) {
      changeSeries(item, occurrence, { start, end, allDay });
      return;
    }
    setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end, allDay, resources } : e)));
  }

  function editEvent(item: Event) {
    action("onEventEdit")(item);
    const title = window.prompt("Event title", item.title);
    if (title) {
      setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, title } : e)));
    }
  }

  function deleteEvent(item: Event, occurrence?: EventOccurrence) {
    action("onEventDelete")({ item, occurrence });
    if (occurrence) {
      changeSeries(item, occurrence, null);
      return;
    }
    setItems((prev) => prev.filter((e) => e.id !== item.id));
  }

  return {
    items,
    eventTimeFrameResolver: (item: Event) => ({ start: item.start, end: item.end }),
    eventKeyResolver: (item: Event) => item.id,
    eventRecurrenceResolver: (item: Event) => item.rule,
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
        <span style={{ ...ellipsisStyle, flex: 1, fontWeight: 600 }}>
          {part.occurrence && (
            <span aria-label="Repeats" title="Repeats" style={{ marginRight: 4 }}>
              ↻
            </span>
          )}
          {item.title}
        </span>
      );

      const deleteButton = (
        <button
          type="button"
          aria-label={`Delete ${item.title}`}
          // the Delete key does it on the focused event
          tabIndex={-1}
          draggable={false}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            deleteEvent(item, part.occurrence);
          }}
          className={storyStyles.deleteButton}
        >
          <svg aria-hidden viewBox="0 0 8 8" className={storyStyles.deleteButton__icon}>
            <path d="M1 1 7 7M7 1 1 7" />
          </svg>
        </button>
      );

      const cardColor = { "--ww-event-dot": color.dot } as CSSProperties;

      // a line of the agenda: the button is at its end, after what the calendar adds to the card
      if (view === "agenda") {
        return (
          <div className={storyStyles.agendaLine}>
            <div className="ww-event-card" style={cardColor}>
              {title}
            </div>
            {deleteButton}
          </div>
        );
      }

      // a bar or a line of the month: the calendar's card, with the event's color
      if (part.allDay || view === "month") {
        return (
          <div className="ww-event-card" style={cardColor}>
            <div className={storyStyles.card__line}>
              {title}
              {deleteButton}
            </div>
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
            {formatTime(occurrenceTimes(item, part).start)} – {formatTime(occurrenceTimes(item, part).end)}
          </div>
        </div>
      );
    },
  };
}

/** `Calendar` with the events of {@link useEditableEvents}. */
export function EditableCalendar({
  initialEvents = NO_EVENTS,
  renderEvent,
  seriesScope,
  ...props
}: EditableCalendarProps) {
  const editable = useEditableEvents(initialEvents, renderEvent, seriesScope);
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

import { useRef, useState } from "react";
import type { ComponentProps, CSSProperties } from "react";

import { de } from "date-fns/locale/de";
import { enUS } from "date-fns/locale/en-US";
import { fr } from "date-fns/locale/fr";
import { ru } from "date-fns/locale/ru";
import { zhCN } from "date-fns/locale/zh-CN";

import Calendar from "./Calendar";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DateLocalizationProvider } from "./date-localization";

const COLORS = {
  blue: { background: "#dbeafe", border: "#2563eb", text: "#1e3a8a" },
  green: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
  amber: { background: "#fef3c7", border: "#d97706", text: "#78350f" },
  rose: { background: "#ffe4e6", border: "#e11d48", text: "#881337" },
  violet: { background: "#ede9fe", border: "#7c3aed", text: "#4c1d95" },
};

type EventColor = keyof typeof COLORS;

const COLOR_NAMES = Object.keys(COLORS) as EventColor[];

type Event = { id: string; title: string; start: Date; end: Date; color: EventColor };

const events: Event[] = [
  { id: "1", title: "Morning standup", start: new Date(2024, 4, 13, 9), end: new Date(2024, 4, 13, 9, 30), color: "blue" },
  { id: "2", title: "Design review", start: new Date(2024, 4, 14, 11), end: new Date(2024, 4, 14, 12), color: "violet" },
  { id: "3", title: "Lunch", start: new Date(2024, 4, 15, 12), end: new Date(2024, 4, 15, 13), color: "green" },
  { id: "4", title: "Client call", start: new Date(2024, 4, 16, 15), end: new Date(2024, 4, 16, 15, 45), color: "rose" },
  { id: "5", title: "Retro", start: new Date(2024, 4, 17, 10), end: new Date(2024, 4, 17, 11), color: "amber" },
];

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

const deleteButtonStyle: CSSProperties = {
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

const ellipsisStyle: CSSProperties = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

function Demo({ children }: { children: React.ReactNode }) {
  return (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      <div style={{ height: 600, fontFamily: "system-ui, -apple-system, sans-serif" }}>{children}</div>
    </DateLocalizationProvider>
  );
}

type EditableCalendarProps = Omit<
  ComponentProps<typeof Calendar<Event>>,
  "items" | "children" | "eventTimeFrameResolver" | "eventKeyResolver"
> & {
  initialEvents?: Event[];
};

/**
 * Calendar with local state:
 * - double click an empty slot to add an event
 * - drag or resize an event to update its time
 * - double click an event title to rename it, click × to delete it
 */
function EditableCalendar({ initialEvents = [], ...props }: EditableCalendarProps) {
  const [items, setItems] = useState(initialEvents);
  const nextId = useRef(initialEvents.length + 1);

  function createEvent(start: Date, end: Date) {
    const id = String(nextId.current++);
    const color = COLOR_NAMES[(Number(id) - 1) % COLOR_NAMES.length];
    setItems((prev) => [...prev, { id, title: `New event ${id}`, start, end, color }]);
  }

  function changeEvent(item: Event, start: Date, end: Date) {
    setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end } : e)));
  }

  function editEvent(item: Event) {
    const title = window.prompt("Event title", item.title);
    if (title) {
      setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, title } : e)));
    }
  }

  function deleteEvent(item: Event) {
    setItems((prev) => prev.filter((e) => e.id !== item.id));
  }

  return (
    <Calendar
      {...props}
      items={items}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      eventKeyResolver={(item) => item.id}
      onEventCreate={createEvent}
      onEventChange={changeEvent}
      onEventEdit={editEvent}
      onEventDelete={deleteEvent}
    >
      {(item, view) => {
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

        if (view === "month") {
          return (
            <div style={{ display: "flex", alignItems: "center", gap: 4, color: color.text }}>
              <span
                style={{
                  flex: "none",
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: color.border,
                }}
              />
              {title}
              {deleteButton}
            </div>
          );
        }

        return (
          <div
            style={{
              boxSizing: "border-box",
              height: "100%",
              padding: "4px 6px",
              borderRadius: 6,
              borderLeft: `3px solid ${color.border}`,
              background: color.background,
              color: color.text,
              fontSize: 12,
              lineHeight: "16px",
              boxShadow: "0 1px 2px rgba(0, 0, 0, 0.08)",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
              {title}
              {deleteButton}
            </div>
            <div style={{ ...ellipsisStyle, opacity: 0.8 }}>
              {formatTime(item.start)} – {formatTime(item.end)}
            </div>
          </div>
        );
      }}
    </Calendar>
  );
}

export const Week = () => (
  <Demo>
    <EditableCalendar defaultViewValue={new Date(2024, 4, 15)} initialEvents={events} />
  </Demo>
);

export const Day = () => (
  <Demo>
    <EditableCalendar
      defaultView="day"
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
    />
  </Demo>
);

export const Month = () => (
  <Demo>
    <EditableCalendar
      defaultView="month"
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
    />
  </Demo>
);

export const EmptyWeek = () => (
  <Demo>
    <EditableCalendar defaultViewValue={new Date(2024, 4, 15)} />
  </Demo>
);

/** One adapter per language: the adapter's locale drives dates and interface text. */
const ADAPTERS = {
  "English (UK)": new DateFnsAdapter(),
  "English (US)": new DateFnsAdapter({ locale: enUS }),
  Русский: new DateFnsAdapter({ locale: ru }),
  Deutsch: new DateFnsAdapter({ locale: de }),
  Français: new DateFnsAdapter({ locale: fr }),
  中文: new DateFnsAdapter({ locale: zhCN }),
};

type LanguageName = keyof typeof ADAPTERS;

export const Localization = () => {
  const [language, setLanguage] = useState<LanguageName>("Русский");

  return (
    <div style={{ fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <label style={{ display: "inline-flex", gap: 8, marginBottom: 12 }}>
        Language
        <select value={language} onChange={(e) => setLanguage(e.target.value as LanguageName)}>
          {Object.keys(ADAPTERS).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <DateLocalizationProvider adapter={ADAPTERS[language]}>
        <div style={{ height: 600 }}>
          <EditableCalendar defaultViewValue={new Date(2024, 4, 15)} initialEvents={events} />
        </div>
      </DateLocalizationProvider>
    </div>
  );
};

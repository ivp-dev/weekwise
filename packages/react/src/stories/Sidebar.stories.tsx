import { useState } from "react";

import { sidebar } from "../sidebar";
import { COLORS, Demo, EditableCalendar, events } from "./shared";
import type { Story } from "./shared";

const CALENDARS = [
  { name: "Work", color: COLORS.blue.dot },
  { name: "Team", color: COLORS.green.dot },
  { name: "Personal", color: COLORS.amber.dot },
];

function NewEventButton({ close }: { close: () => void }) {
  return (
    <button
      type="button"
      onClick={close}
      style={{
        height: 36,
        borderRadius: 10,
        background: "var(--ww-accent, #4f46e5)",
        color: "#fff",
        fontWeight: 600,
      }}
    >
      New event
    </button>
  );
}

function CalendarList() {
  const [shown, setShown] = useState(() => new Set(CALENDARS.map(({ name }) => name)));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
      <span
        style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.6 }}
      >
        Calendars
      </span>
      {CALENDARS.map(({ name, color }) => (
        <label key={name} style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={shown.has(name)}
            style={{ accentColor: color }}
            onChange={() =>
              setShown((current) => {
                const next = new Set(current);
                if (!next.delete(name)) next.add(name);
                return next;
              })
            }
          />
          {name}
        </label>
      ))}
    </div>
  );
}

type SidebarArgs = { mode: "static" | "offcanvas" };

/**
 * A sidebar beside the calendar, or sliding in from the toolbar: `render` places the date picker
 * (`children`) among your content, here a button above it and a list of calendars under it.
 */
export const Sidebar: Story<SidebarArgs> = ({ mode }) => (
  <Demo>
    <EditableCalendar
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
      sidebar={sidebar({
        mode,
        render: ({ children, close }) => (
          <>
            <NewEventButton close={close} />
            {children}
            <CalendarList />
          </>
        ),
      })}
    />
  </Demo>
);
Sidebar.args = { mode: "static" };
Sidebar.argTypes = { mode: { options: ["static", "offcanvas"], control: { type: "radio" } } };

/** A sidebar that slides in, opened and closed by the page (`open` with `onOpenChange`). */
export const ControlledOffcanvas = () => {
  const [open, setOpen] = useState(false);
  return (
    <Demo>
      <p>
        <button type="button" onClick={() => setOpen(true)}>
          Open the sidebar from the page
        </button>{" "}
        open: {String(open)}
      </p>
      <EditableCalendar
        defaultViewValue={new Date(2024, 4, 15)}
        initialEvents={events}
        sidebar={sidebar({
          mode: "offcanvas",
          open,
          onOpenChange: setOpen,
          render: ({ children }) => (
            <>
              {children}
              <CalendarList />
            </>
          ),
        })}
      />
    </Demo>
  );
};

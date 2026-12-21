import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

import DatePicker from "../components/calendar-date-picker";
import DateNavigator from "../components/date-navigator";
import { COLORS, Demo, EditableCalendar, events } from "./shared";

const CALENDARS = [
  { name: "Work", color: COLORS.blue.dot },
  { name: "Team", color: COLORS.green.dot },
  { name: "Personal", color: COLORS.amber.dot },
];

function NewEventButton({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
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

const panelStyle = { display: "flex", flexDirection: "column", gap: 16, padding: "12px 0" } as const;

/** The calendar's element, from its `ref`: the page's column and drawer go in it, for its theme and font. */
const CalendarElement = createContext<HTMLElement | null>(null);

/** The calendar with its element given to the date navigator of the page's. */
function CalendarWithElement({ renderDateNavigator }: { renderDateNavigator: () => ReactNode }) {
  const [calendar, setCalendar] = useState<HTMLDivElement | null>(null);
  return (
    <CalendarElement.Provider value={calendar}>
      <EditableCalendar
        ref={setCalendar}
        defaultViewValue={new Date(2024, 4, 15)}
        initialEvents={events}
        renderDateNavigator={renderDateNavigator}
      />
    </CalendarElement.Provider>
  );
}

/** The heading alone in the toolbar, and the date picker in a column beside the calendar. */
function SidebarNavigator() {
  const calendar = useContext(CalendarElement);
  return (
    <>
      <DateNavigator picker={false} />
      {calendar &&
        createPortal(
          <aside style={panelStyle}>
            <NewEventButton />
            <DatePicker compact />
            <CalendarList />
          </aside>,
          calendar
        )}
    </>
  );
}

const renderSidebarNavigator = () => <SidebarNavigator />;

/**
 * A sidebar: `renderDateNavigator` puts the heading alone in the toolbar, and the date picker in
 * a column of the page's, put in the calendar's element with a portal: there it is a column beside
 * the calendar, with its theme and font.
 */
export const Sidebar = () => (
  <Demo>
    <CalendarWithElement renderDateNavigator={renderSidebarNavigator} />
  </Demo>
);

/**
 * A button of the page's before the heading, and the date picker in its drawer: a `<dialog>` in
 * the calendar's element, with its theme and font. It closes on Escape, a press beside it and a
 * date picked.
 */
function OffcanvasNavigator() {
  const calendar = useContext(CalendarElement);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || open === dialog.open) return;
    if (open) dialog.showModal();
    else dialog.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label="Calendars"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        style={{ width: 44, height: 44, borderRadius: 12, fontSize: 18, flexShrink: 0 }}
      >
        ☰
      </button>
      <DateNavigator />
      {calendar &&
        createPortal(
          <dialog
            ref={dialogRef}
            aria-label="Calendars"
            // Escape closes it too
            onClose={() => setOpen(false)}
            // a press on the shade beside it
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
            style={{
              inset: "0 auto 0 0",
              width: 288,
              maxWidth: "calc(100% - 48px)",
              height: "100%",
              maxHeight: "none",
              margin: 0,
              padding: "12px 16px",
              border: 0,
              boxSizing: "border-box",
              background: "var(--ww-bg, #fff)",
              color: "var(--ww-text, #18181b)",
            }}
          >
            <div style={panelStyle}>
              <NewEventButton onClick={() => setOpen(false)} />
              <DatePicker compact onPick={() => setOpen(false)} />
              <CalendarList />
            </div>
          </dialog>,
          calendar
        )}
    </>
  );
}

const renderOffcanvasNavigator = () => <OffcanvasNavigator />;

/** A sidebar that slides in, from a button of the page's in the toolbar. */
export const Offcanvas = () => (
  <Demo>
    <CalendarWithElement renderDateNavigator={renderOffcanvasNavigator} />
  </Demo>
);

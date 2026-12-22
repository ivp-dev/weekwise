import { createContext, useContext, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { DateLocalizationProvider, DateNavigator, DatePicker } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { COLORS, type DemoEvent, type EventColor } from "./events";

const adapter = new DateFnsAdapter();

/** The user's calendars, each with the events of some colors. */
const CALENDARS: { name: string; dot: string; colors: EventColor[] }[] = [
  { name: "Work", dot: COLORS.blue.dot, colors: ["blue", "violet", "rose"] },
  { name: "Focus", dot: COLORS.amber.dot, colors: ["amber"] },
  { name: "Personal", dot: COLORS.green.dot, colors: ["green"] },
];

type SidebarState = {
  /** The calendar's element: the column and the drawer go in it, for its theme and font. */
  calendarElement: HTMLElement | null;
  hidden: ReadonlySet<string>;
  toggle: (name: string) => void;
};

const SidebarContext = createContext<SidebarState>({ calendarElement: null, hidden: new Set(), toggle: () => {} });

const WIDE = "(min-width: 50rem)";
const subscribeWide = (onChange: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
/** Whether the page has room for a column beside the calendar. */
const useIsWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches);

function CalendarList() {
  const { hidden, toggle } = useContext(SidebarContext);
  return (
    <fieldset style={{ display: "grid", gap: 8, margin: 0, padding: 0, border: 0, fontSize: 14 }}>
      <legend style={{ marginBottom: 8, padding: 0, fontSize: 12, fontWeight: 600, color: "var(--ww-muted, inherit)" }}>
        Calendars
      </legend>
      {CALENDARS.map(({ name, dot }) => (
        <label key={name} style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={!hidden.has(name)}
            onChange={() => toggle(name)}
            style={{ accentColor: dot }}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

const panel = { display: "flex", flexDirection: "column", gap: 20, padding: "12px 0" } as const;

/** The heading alone, and the date picker in a column; without room for it, the heading's popover. */
function ColumnNavigator() {
  const { calendarElement } = useContext(SidebarContext);
  const isWide = useIsWide();
  const column = (
    <aside style={panel}>
      <DatePicker compact />
      <CalendarList />
    </aside>
  );
  return (
    <>
      <DateNavigator picker={!isWide} />
      {isWide && calendarElement && createPortal(column, calendarElement)}
    </>
  );
}

/** A button before the heading, and the date picker in a `<dialog>` that it opens. */
function DrawerNavigator() {
  const { calendarElement } = useContext(SidebarContext);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const close = () => drawerRef.current?.close();
  // over the calendar, not the page: its backdrop, and the panel on it
  const drawer = (
    <dialog
      ref={drawerRef}
      aria-label="Sidebar"
      onClick={(event) => event.target === event.currentTarget && close()}
      onKeyDown={(event) => event.key === "Escape" && close()}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 10,
        boxSizing: "border-box",
        width: "100%",
        height: "100%",
        maxWidth: "none",
        maxHeight: "none",
        margin: 0,
        padding: 0,
        border: 0,
        borderRadius: "var(--ww-radius, 18px)",
        overflow: "hidden",
        // the backdrop: a dialog's own `::backdrop` comes only with `showModal()`, over the page
        background: "light-dark(rgba(24, 24, 27, 0.4), rgba(0, 0, 0, 0.65))",
        backdropFilter: "blur(2px)",
        color: "var(--ww-text, light-dark(#18181b, #f4f4f5))",
      }}
    >
      <div
        style={{
          ...panel,
          boxSizing: "border-box",
          width: 288,
          maxWidth: "calc(100% - 48px)",
          height: "100%",
          padding: "12px 16px",
          overflowY: "auto",
          background: "var(--ww-bg, light-dark(#fff, #18181b))",
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.24)",
        }}
      >
        <DatePicker compact onPick={close} />
        <CalendarList />
      </div>
    </dialog>
  );
  return (
    <>
      <button
        type="button"
        aria-label="Open the sidebar"
        aria-haspopup="dialog"
        onClick={() => drawerRef.current?.show()}
        style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 12, fontSize: 18 }}
      >
        ☰
      </button>
      <DateNavigator picker={false} />
      {calendarElement && createPortal(drawer, calendarElement)}
    </>
  );
}

const renderColumn = () => <ColumnNavigator />;
const renderDrawer = () => <DrawerNavigator />;

/** The date picker and a list of calendars in a sidebar: a column beside the calendar, or a drawer. */
export default function SidebarDemo({ drawer = false }: { drawer?: boolean }) {
  const [calendarElement, setCalendarElement] = useState<HTMLElement | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());

  const sidebar = useMemo<SidebarState>(
    () => ({
      calendarElement,
      hidden,
      toggle: (name) =>
        setHidden((current) => {
          const next = new Set(current);
          if (!next.delete(name)) next.add(name);
          return next;
        }),
    }),
    [calendarElement, hidden]
  );
  const isShown = ({ color }: DemoEvent) =>
    !CALENDARS.some(({ name, colors }) => hidden.has(name) && colors.includes(color));

  return (
    <DateLocalizationProvider adapter={adapter}>
      <SidebarContext.Provider value={sidebar}>
        <DemoCalendar
          defaultView={drawer ? "week" : "day"}
          scrollable
          style={{ height: 560 }}
          isShown={isShown}
          onElement={setCalendarElement}
          renderDateNavigator={drawer ? renderDrawer : renderColumn}
        />
      </SidebarContext.Provider>
    </DateLocalizationProvider>
  );
}

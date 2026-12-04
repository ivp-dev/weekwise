import { useRef, useState } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";


import { de } from "date-fns/locale/de";
import { enGB } from "date-fns/locale/en-GB";
import { enUS } from "date-fns/locale/en-US";
import { es } from "date-fns/locale/es";
import { fi } from "date-fns/locale/fi";
import { fr } from "date-fns/locale/fr";
import { it } from "date-fns/locale/it";
import { ja } from "date-fns/locale/ja";
import { ko } from "date-fns/locale/ko";
import { nl } from "date-fns/locale/nl";
import { pl } from "date-fns/locale/pl";
import { ptBR } from "date-fns/locale/pt-BR";
import { ru } from "date-fns/locale/ru";
import { tr } from "date-fns/locale/tr";
import { uk } from "date-fns/locale/uk";
import { zhCN } from "date-fns/locale/zh-CN";
import type { Locale as DateFnsLocale } from "date-fns";
import dayjsDe from "dayjs/locale/de";
import dayjsEn from "dayjs/locale/en";
import dayjsEnGB from "dayjs/locale/en-gb";
import dayjsEs from "dayjs/locale/es";
import dayjsFi from "dayjs/locale/fi";
import dayjsFr from "dayjs/locale/fr";
import dayjsIt from "dayjs/locale/it";
import dayjsJa from "dayjs/locale/ja";
import dayjsKo from "dayjs/locale/ko";
import dayjsNl from "dayjs/locale/nl";
import dayjsPl from "dayjs/locale/pl";
import dayjsPtBR from "dayjs/locale/pt-br";
import dayjsRu from "dayjs/locale/ru";
import dayjsTr from "dayjs/locale/tr";
import dayjsUk from "dayjs/locale/uk";
import dayjsZhCN from "dayjs/locale/zh-cn";

import Calendar from "./Calendar";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import { DayjsAdapter, type DayjsLocale } from "@weekwise/adapter-dayjs";
import { LuxonAdapter } from "@weekwise/adapter-luxon";
import type { DateAdapter } from "@weekwise/core";

import { DateLocalizationProvider } from "./date-localization";
import type { CalendarView } from "./Calendar.types";

/**
 * Story with Ladle controls. Typed locally: importing `@ladle/react` pulls its untyped-for-us
 * .tsx sources into the typecheck.
 */
type Story<TArgs> = ((args: TArgs) => ReactNode) & {
  args?: Partial<TArgs>;
  argTypes?: Partial<Record<keyof TArgs, { options?: unknown[]; control?: { type: string; [key: string]: unknown } }>>;
};

/** Logs calendar callbacks to the browser console. */
function action(name: string) {
  return (...args: unknown[]) => console.info(`[weekwise] ${name}`, ...args);
}

const COLORS = {
  blue: { background: "#eef0ff", border: "#dadffb", dot: "#6366f1", text: "#3730a3" },
  green: { background: "#e3f5f1", border: "#c9eae2", dot: "#14b8a6", text: "#115e59" },
  amber: { background: "#fff3df", border: "#f8e2bc", dot: "#f59e0b", text: "#8a3b0b" },
  rose: { background: "#fdebee", border: "#f8d3da", dot: "#f43f5e", text: "#9f1239" },
  violet: { background: "#f3eeff", border: "#e4dafb", dot: "#8b5cf6", text: "#5b21b6" },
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

/** Events across midnight: their parts are flat where they continue into another day. */
const CONTINUED_PARTS_CSS = `
[data-continues-before] > div > div { border-top-left-radius: 0 !important; border-top-right-radius: 0 !important; border-top-style: dashed !important; }
[data-continues-after] > div > div { border-bottom-left-radius: 0 !important; border-bottom-right-radius: 0 !important; border-bottom-style: dashed !important; }
`;

function Demo({ children }: { children: ReactNode }) {
  return (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      <style>{CONTINUED_PARTS_CSS}</style>
      <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>{children}</div>
    </DateLocalizationProvider>
  );
}

type EditableCalendarProps = Omit<
  ComponentProps<typeof Calendar<Event>>,
  "items" | "children" | "eventTimeFrameResolver" | "eventKeyResolver"
> & {
  initialEvents?: Event[];
  /** Replaces the default event content. */
  renderEvent?: (item: Event, view: CalendarView) => ReactNode;
};

/**
 * Calendar with local state:
 * - double click an empty slot to add an event
 * - drag or resize an event to update its time
 * - double click an event title to rename it, click × to delete it
 */
const NO_EVENTS: Event[] = [];

function EditableCalendar({ initialEvents = NO_EVENTS, renderEvent, ...props }: EditableCalendarProps) {
  const [items, setItems] = useState(initialEvents);
  const nextId = useRef(initialEvents.length + 1);

  function createEvent(start: Date, end: Date) {
    action("onEventCreate")({ start, end });
    const id = String(nextId.current++);
    const color = COLOR_NAMES[(Number(id) - 1) % COLOR_NAMES.length];
    setItems((prev) => [...prev, { id, title: `New event ${id}`, start, end, color }]);
  }

  function changeEvent(item: Event, start: Date, end: Date) {
    action("onEventChange")({ item, start, end });
    setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end } : e)));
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

  return (
    <Calendar
      onChangeView={action("onChangeView")}
      onChangeViewValue={action("onChangeViewValue")}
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
        if (renderEvent) {
          return renderEvent(item, view);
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
            style={{
              boxSizing: "border-box",
              height: "100%",
              padding: "4px 8px",
              borderRadius: 8,
              border: `1px solid ${color.border}`,
              background: color.background,
              color: color.text,
              fontSize: 12,
              lineHeight: "16px",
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

type Library = "date-fns" | "Day.js" | "Luxon";

type LanguageLocales = { dateFns: DateFnsLocale; dayjs: DayjsLocale; luxon: string };

/** The same language in every supported date library. */
function language(dateFns: DateFnsLocale, dayjs: DayjsLocale, luxon: string): LanguageLocales {
  return { dateFns, dayjs, luxon };
}

/** Languages with built-in labels (screen-reader names of the buttons, "+3 more"). */
const BUILT_IN_LANGUAGES = {
  "English (UK)": language(enGB, dayjsEnGB, "en-GB"),
  "English (US)": language(enUS, dayjsEn, "en-US"),
  Русский: language(ru, dayjsRu, "ru"),
  Deutsch: language(de, dayjsDe, "de"),
  Français: language(fr, dayjsFr, "fr"),
  Español: language(es, dayjsEs, "es"),
  Italiano: language(it, dayjsIt, "it"),
  Nederlands: language(nl, dayjsNl, "nl"),
  中文: language(zhCN, dayjsZhCN, "zh-CN"),
  Українська: language(uk, dayjsUk, "uk"),
  "Português (Brasil)": language(ptBR, dayjsPtBR, "pt-BR"),
  Polski: language(pl, dayjsPl, "pl"),
  Türkçe: language(tr, dayjsTr, "tr"),
  日本語: language(ja, dayjsJa, "ja"),
  한국어: language(ko, dayjsKo, "ko"),
};

/**
 * A language without built-in labels: "Tänään", "Päivä", "Viikko", "Kuukausi" come from the
 * browser's Intl data, the screen-reader labels stay in English (see `CustomMessages`).
 */
const INTL_LANGUAGES = {
  Suomi: language(fi, dayjsFi, "fi"),
};

const LANGUAGES = { ...BUILT_IN_LANGUAGES, ...INTL_LANGUAGES };

type LanguageName = keyof typeof LANGUAGES;

/** One adapter per library: any of them can drive the calendar. */
const LIBRARIES: Record<Library, (locales: LanguageLocales) => DateAdapter> = {
  "date-fns": ({ dateFns }) => new DateFnsAdapter({ locale: dateFns }),
  "Day.js": ({ dayjs }) => new DayjsAdapter({ locale: dayjs }),
  Luxon: ({ luxon }) => new LuxonAdapter({ locale: luxon }),
};

/** One adapter per library and language: the adapter's locale drives dates and interface text. */
const ADAPTERS = Object.fromEntries(
  Object.entries(LIBRARIES).map(([library, create]) => [
    library,
    Object.fromEntries(
      Object.entries(LANGUAGES).map(([name, locales]) => [name, create(locales)])
    ),
  ])
) as Record<Library, Record<LanguageName, DateAdapter>>;

export const Localization = () => {
  const [library, setLibrary] = useState<Library>("date-fns");
  const [language, setLanguage] = useState<LanguageName>("English (US)");

  return (
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <div style={{ display: "flex", gap: 16, marginBottom: 12 }}>
        <label style={{ display: "inline-flex", gap: 8 }}>
          Date library
          <select value={library} onChange={(e) => setLibrary(e.target.value as Library)}>
            {Object.keys(LIBRARIES).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label style={{ display: "inline-flex", gap: 8 }}>
          Language
          <select value={language} onChange={(e) => setLanguage(e.target.value as LanguageName)}>
            <optgroup label="Built-in labels">
              {Object.keys(BUILT_IN_LANGUAGES).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </optgroup>
            <optgroup label="Not in the list: from Intl">
              {Object.keys(INTL_LANGUAGES).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </optgroup>
          </select>
        </label>
      </div>
      <DateLocalizationProvider adapter={ADAPTERS[library][language]}>
        <EditableCalendar defaultViewValue={new Date(2024, 4, 15)} initialEvents={events} />
      </DateLocalizationProvider>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Feature stories                                                            */
/* -------------------------------------------------------------------------- */

const MAY_15 = new Date(2024, 4, 15);

/** `day` in the week of May 13, 2024 (0 = Monday) at `hour`:`minute`. */
function at(day: number, hour: number, minute = 0) {
  return new Date(2024, 4, 13 + day, hour, minute);
}

function event(id: string, title: string, start: Date, end: Date, color: EventColor): Event {
  return { id, title, start, end, color };
}

type PlaygroundArgs = {
  view: CalendarView;
  timeStep: number;
  startWeek: number;
  hourMin: number;
  hourMax: number;
  hideMinMaxTime: boolean;
  scrollable: boolean;
  disabled: boolean;
  disableWeekends: boolean;
};

/** Every prop as a control. Changing the view or the first day of the week remounts the calendar. */
export const Playground: Story<PlaygroundArgs> = ({ view, startWeek, hourMin, hourMax, disableWeekends, ...args }) => (
  <Demo>
    <EditableCalendar
      key={`${view}-${startWeek}`}
      {...args}
      defaultView={view}
      startWeek={startWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6}
      timeFrame={{ hourMin, hourMax }}
      getIsDayDisabled={disableWeekends ? isWeekend : undefined}
      defaultViewValue={MAY_15}
      initialEvents={events}
    />
  </Demo>
);

Playground.args = {
  view: "week",
  timeStep: 15,
  startWeek: 1,
  hourMin: 0,
  hourMax: 24,
  hideMinMaxTime: false,
  scrollable: false,
  disabled: false,
  disableWeekends: false,
};

Playground.argTypes = {
  view: { options: ["day", "week", "month"], control: { type: "radio" } },
  timeStep: { options: [5, 10, 15, 30, 60], control: { type: "select" } },
  startWeek: { options: [0, 1, 2, 3, 4, 5, 6], control: { type: "select" } },
  hourMin: { control: { type: "range", min: 0, max: 23, step: 1 } },
  hourMax: { control: { type: "range", min: 1, max: 24, step: 1 } },
};

/** Events around the current date: the "now" line, and today is editable only from now on. */
export const Today = () => {
  const [initialEvents] = useState(() => {
    const today = new Date();
    const day = (offset: number, hour: number, minute = 0) =>
      new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, hour, minute);

    return [
      event("1", "Yesterday's sync", day(-1, 10), day(-1, 11), "blue"),
      event("2", "Breakfast", day(0, 8), day(0, 9), "green"),
      event("3", "Focus time", day(0, 13), day(0, 15), "violet"),
      event("4", "Evening run", day(0, 19), day(0, 20), "amber"),
      event("5", "Planning", day(1, 11), day(1, 12, 30), "rose"),
    ];
  });

  return (
    <Demo>
      <EditableCalendar initialEvents={initialEvents} timeFrame={{ hourMin: 0, hourMax: 24 }} />
    </Demo>
  );
};

/** `timeFrame` limits creating, moving and resizing to 8:00–19:00; the rest of the day is shaded. */
export const WorkingHours = () => (
  <Demo>
    <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} timeFrame={{ hourMin: 8, hourMax: 19 }} />
  </Demo>
);

/** `hideMinMaxTime` with a `timeFrame` renders only the working hours. */
export const HideMinMaxTime = () => (
  <Demo>
    <EditableCalendar
      defaultViewValue={MAY_15}
      initialEvents={events}
      timeFrame={{ hourMin: 8, hourMax: 19 }}
      hideMinMaxTime
    />
  </Demo>
);

/** `scrollable` fits the calendar into its height (600px here) and scrolls the timeline; dragging near an edge auto-scrolls. */
export const Scrollable = () => (
  <Demo>
    <EditableCalendar style={{ height: 600 }} defaultViewValue={MAY_15} initialEvents={events} scrollable />
  </Demo>
);

const STEPS = [5, 15, 30, 60];

/** `timeStep` sets the grid that creating, moving and resizing snap to. */
export const TimeStep = () => {
  const [timeStep, setTimeStep] = useState(30);

  return (
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <label style={{ display: "inline-flex", gap: 8, marginBottom: 12 }}>
        Step, minutes
        <select value={timeStep} onChange={(e) => setTimeStep(Number(e.target.value))}>
          {STEPS.map((step) => (
            <option key={step}>{step}</option>
          ))}
        </select>
      </label>
      <Demo>
        <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} timeStep={timeStep} />
      </Demo>
    </div>
  );
};

/** `startWeek` overrides the locale's first day of the week; here, Sunday. */
export const StartWeekOnSunday = () => (
  <Demo>
    <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} startWeek={0} />
  </Demo>
);

function isWeekend(date: Date) {
  return date.getDay() === 0 || date.getDay() === 6;
}

/** `getIsDayDisabled` blocks creating and dropping events on weekends. */
export const DisabledDays = () => (
  <Demo>
    <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} getIsDayDisabled={isWeekend} />
  </Demo>
);

/** `disabled` turns off creating, moving and resizing; navigation still works. */
export const ReadOnly = () => (
  <Demo>
    <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} disabled />
  </Demo>
);

/**
 * Events across midnight show in every day they cover. Drag the bottom edge of an event
 * into a later day (or the top edge into an earlier one) to stretch it there, like in
 * macOS Calendar; drag any of its days to move it whole.
 */
export const MultiDayEvents = () => (
  <Demo>
    <EditableCalendar
      defaultViewValue={MAY_15}
      initialEvents={[
        event("1", "Night shift", at(0, 20), at(1, 6), "violet"),
        event("2", "Conference", at(2, 9), at(4, 17), "blue"),
        event("3", "Standup", at(1, 9), at(1, 9, 30), "green"),
        event("4", "Retro", at(4, 10), at(4, 11), "amber"),
      ]}
    />
  </Demo>
);

/** Overlapping events share the column side by side. */
export const OverlappingEvents = () => (
  <Demo>
    <EditableCalendar
      defaultViewValue={MAY_15}
      initialEvents={[
        event("1", "Team sync", at(1, 9), at(1, 10, 30), "blue"),
        event("2", "1:1 with Anna", at(1, 9, 30), at(1, 10), "rose"),
        event("3", "Interview", at(1, 10), at(1, 11, 30), "violet"),
        event("4", "Lunch", at(1, 12), at(1, 13), "green"),
        event("5", "Workshop", at(2, 13), at(2, 17), "amber"),
        event("6", "Call A", at(2, 14), at(2, 15), "blue"),
        event("7", "Call B", at(2, 14), at(2, 15), "rose"),
        event("8", "Call C", at(2, 14, 30), at(2, 15, 30), "green"),
        event("9", "Short", at(3, 11), at(3, 11, 15), "violet"),
        event("10", "Very short", at(3, 11, 15), at(3, 11, 30), "amber"),
      ]}
    />
  </Demo>
);

const BUSY_TITLES = ["Standup", "Review", "Lunch", "Call", "Sync", "Planning", "Gym", "Dinner"];

/** A month with up to five events a day: cells show three and "+N more". Needs ~140px per week row. */
export const BusyMonth = () => {
  const [initialEvents] = useState(() =>
    Array.from({ length: 31 }, (_, day) => {
      const count = (day * 7) % 6;
      return Array.from({ length: count }, (_, idx) => {
        const id = `${day}-${idx}`;
        const start = new Date(2024, 4, day + 1, 9 + idx * 2);
        const end = new Date(2024, 4, day + 1, 10 + idx * 2);
        const title = BUSY_TITLES[(day + idx) % BUSY_TITLES.length];
        return event(id, title, start, end, COLOR_NAMES[(day + idx) % COLOR_NAMES.length]);
      });
    }).flat()
  );

  return (
    <Demo>
      <EditableCalendar style={{ height: 1000 }} defaultView="month" defaultViewValue={MAY_15} initialEvents={initialEvents} />
    </Demo>
  );
};

const VIEWS: CalendarView[] = ["day", "week", "month"];

/** `view` and `viewValue` controlled from outside, with the change callbacks. */
export const Controlled = () => {
  const [view, setView] = useState<CalendarView>("week");
  const [viewValue, setViewValue] = useState(MAY_15);

  return (
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
        {VIEWS.map((item) => (
          <label key={item} style={{ display: "inline-flex", gap: 4 }}>
            <input type="radio" checked={view === item} onChange={() => setView(item)} />
            {item}
          </label>
        ))}
        <input
          type="date"
          value={toInputValue(viewValue)}
          onChange={(e) => e.target.valueAsDate && setViewValue(fromInputValue(e.target.value))}
        />
        <button type="button" onClick={() => setViewValue(MAY_15)}>
          Back to May 15, 2024
        </button>
      </div>
      <Demo>
        <EditableCalendar
          initialEvents={events}
          view={view}
          viewValue={viewValue}
          onChangeView={(next) => {
            action("onChangeView")(next);
            setView(next);
          }}
          onChangeViewValue={(next, currentView) => {
            action("onChangeViewValue")({ viewValue: next, view: currentView });
            setViewValue(next);
          }}
        />
      </Demo>
    </div>
  );
};

function toInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromInputValue(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDuration(from: Date, to: Date) {
  const minutes = Math.round((to.getTime() - from.getTime()) / 60000);
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(" ");
}

function formatPreview(from: Date, to: Date) {
  return (
    <span>
      {formatTime(from)} → {formatTime(to)} <b>· {formatDuration(from, to)}</b>
    </span>
  );
}

/** `pointerPreviewFormat` customizes the label shown while dragging, resizing or creating. */
export const CustomPreviewFormat = () => (
  <Demo>
    <EditableCalendar
      defaultViewValue={MAY_15}
      initialEvents={events}
      pointerPreviewFormat={formatPreview}
    />
  </Demo>
);

/**
 * Finnish gets "Tänään", "Päivä", "Viikko", "Kuukausi" from Intl; these are the labels Intl
 * cannot phrase well: without them they stay in English, and the month arrows read
 * "Viime kuussa" ("in last month").
 */
const FI_MESSAGES = {
  previous: "Edellinen",
  next: "Seuraava",
  chooseDate: "Valitse päivämäärä",
  previousMonth: "Edellinen kuukausi",
  nextMonth: "Seuraava kuukausi",
  more: (count: number) => `+${count} lisää`,
};

const FI_ADAPTER = new DateFnsAdapter({ locale: fi });

/** `messages` polishes a language without built-in labels on top of what Intl gives. */
export const CustomMessages = () => (
  <DateLocalizationProvider adapter={FI_ADAPTER} messages={FI_MESSAGES}>
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} />
    </div>
  </DateLocalizationProvider>
);

/** Event content that follows the theme's `--ww-event-*` variables. */
function renderThemedEvent(item: Event, view: CalendarView) {
  if (view === "month") {
    return <div style={ellipsisStyle}>{item.title}</div>;
  }

  return (
    <div
      style={{
        boxSizing: "border-box",
        height: "100%",
        padding: "4px 8px",
        borderRadius: 8,
        border: "1px solid var(--ww-event-border)",
        background: "var(--ww-event-bg)",
        color: "var(--ww-event-text)",
        fontSize: 12,
        lineHeight: "16px",
      }}
    >
      <div style={{ ...ellipsisStyle, fontWeight: 600 }}>{item.title}</div>
      <div style={{ ...ellipsisStyle, opacity: 0.8 }}>
        {formatTime(item.start)} – {formatTime(item.end)}
      </div>
    </div>
  );
}

const THEMES = {
  Violet: {
    "--ww-accent": "#7c3aed",
    "--ww-accent-soft": "#f1ebff",
    "--ww-now": "#f97316",
    "--ww-event-bg": "#ede9fe",
    "--ww-event-border": "#ddd6fe",
    "--ww-event-text": "#4c1d95",
    "--ww-radius": "8px",
  },
  Dark: {
    "--ww-accent": "#a5b4fc",
    "--ww-accent-soft": "#312e81",
    "--ww-now": "#f87171",
    "--ww-text": "#e4e4e7",
    "--ww-muted": "#a1a1aa",
    "--ww-bg": "#18181b",
    "--ww-surface": "#09090b",
    "--ww-bg-muted": "#27272a",
    "--ww-bg-blocked": "#202023",
    "--ww-today-bg": "#1e1b4b55",
    "--ww-border": "#27272a",
    "--ww-border-soft": "#222225",
    "--ww-control-border": "#3f3f46",
    "--ww-event-bg": "#1e293b",
    "--ww-event-border": "#334155",
    "--ww-event-text": "#bfdbfe",
    "--ww-preview-bg": "#e4e4e7",
    "--ww-preview-text": "#18181b",
  },
} as Record<string, CSSProperties>;

/** Theming with the `--ww-*` CSS variables, set on the calendar or any ancestor. */
export const Theming = () => {
  const [theme, setTheme] = useState("Dark");

  return (
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <label style={{ display: "inline-flex", gap: 8, marginBottom: 12 }}>
        Theme
        <select value={theme} onChange={(e) => setTheme(e.target.value)}>
          {Object.keys(THEMES).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <Demo>
        <EditableCalendar
          style={THEMES[theme]}
          defaultViewValue={MAY_15}
          initialEvents={events}
          renderEvent={renderThemedEvent}
        />
      </Demo>
    </div>
  );
};

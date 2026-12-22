import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";

import storyStyles from "./Calendar.stories.module.css";
import "@weekwise/react/themes/fjord.css";
import "@weekwise/react/themes/paper.css";
import "@weekwise/react/themes/midnight.css";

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

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import { DayjsAdapter, type DayjsLocale } from "@weekwise/adapter-dayjs";
import { LuxonAdapter } from "@weekwise/adapter-luxon";
import { getCalendarSize, getCalendarWidth, type DateAdapter } from "@weekwise/core";

import Calendar, {
  DateLocalizationProvider,
  DateNavigator,
  DatePicker,
  type AgendaPeriod,
  type CalendarView,
  type EventPart,
} from "@weekwise/react";
import {
  type Story,
  action,
  type EventColor,
  COLOR_NAMES,
  type Event,
  events,
  allDayEvents,
  recurringEvents,
  resources,
  resourceEvents,
  weekendEvents,
  agendaEvents,
  type SeriesScope,
  formatTime,
  occurrenceTimes,
  ellipsisStyle,
  cardEdges,
  Demo,
  EditableCalendar,
} from "./shared";

export const Week = () => (
  <Demo>
    <EditableCalendar defaultViewValue={new Date(2024, 4, 15)} initialEvents={events} />
  </Demo>
);

/**
 * What `renderEvent` may return: text, shown in the calendar's card (blue); an element with the class
 * `ww-event-card`, the calendar's card with attributes and colors of its own (green); or any other
 * element, which is the whole card (dark). `hourHeight` makes the hours lower.
 */
export const EventCards = () => (
  <Demo>
    <Calendar
      defaultViewValue={new Date(2024, 4, 15)}
      items={events}
      eventKeyResolver={(event) => event.id}
      eventTimeFrameResolver={({ start, end }) => ({ start, end })}
      renderEvent={(event) => {
        const kind = events.indexOf(event) % 3;
        if (kind === 0) return event.title;
        return (
          <div
            className={kind === 1 ? `ww-event-card ${storyStyles.eventMeeting}` : storyStyles.ownCard}
            title={event.title}
          >
            {event.title}
          </div>
        );
      }}
      views={{ day: { hourHeight: 36 }, week: { hourHeight: 36 } }}
    />
  </Demo>
);

/**
 * All-day events in a row above the timeline, bars across their days: past two lanes the row
 * collapses, its label expands it. The month view draws them as solid bars, first in each day.
 */
export const AllDay = () => (
  <Demo>
    <EditableCalendar
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={[...allDayEvents, ...events]}
      eventAllDayResolver={(event) => event.allDay ?? false}
    />
  </Demo>
);

/**
 * Resources: the day and the week split into a column for each of three people and a room. An
 * event dragged to another column is that one's, at the time it is dropped at; "Planning" is of
 * three of them, and only the one it is dragged from changes. "Call back" is nobody's yet.
 */
export const Resources = () => {
  const [byResource, setByResource] = useState(false);
  return (
    <Demo>
      <label style={{ display: "inline-flex", gap: 8, alignItems: "center", marginBottom: 12, fontSize: 14 }}>
        <input type="checkbox" checked={byResource} onChange={(e) => setByResource(e.target.checked)} />
        The whole week of each
      </label>
      <EditableCalendar
        scrollable
        style={{ height: "calc(100vh - 72px)", minHeight: 480 }}
        defaultView="day"
        defaultViewValue={new Date(2024, 4, 15)}
        initialEvents={resourceEvents}
        resources={resources}
        eventResourceResolver={(event) => event.resources}
        eventAllDayResolver={(event) => event.allDay ?? false}
        views={{ day: { resources: true }, week: { resources: byResource ? "byResource" : "byDay" } }}
      />
    </Demo>
  );
};

/**
 * The days shown: a few in a row in place of the week, from any day, and the weekends hidden. The
 * trip and the migration go from Friday to Monday, whether the weekend between them is shown or not.
 */
export const Days = () => {
  const [days, setDays] = useState(3);
  const [isWeekendHidden, setIsWeekendHidden] = useState(false);
  return (
    <Demo>
      <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 12, fontSize: 14 }}>
        <label>
          Days{" "}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Days">
            <option value={0}>Week</option>
            {[1, 2, 3, 4, 7, 14].map((count) => (
              <option key={count}>{count}</option>
            ))}
          </select>
        </label>
        <label style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={isWeekendHidden} onChange={(e) => setIsWeekendHidden(e.target.checked)} />
          Hide weekends
        </label>
      </div>
      <EditableCalendar
        scrollable
        style={{ height: "calc(100vh - 72px)", minHeight: 480 }}
        defaultViewValue={new Date(2024, 4, 17)}
        initialEvents={weekendEvents}
        eventAllDayResolver={(event) => event.allDay ?? false}
        hiddenDays={isWeekendHidden ? [0, 6] : undefined}
        views={{ week: { days: days || undefined } }}
      />
    </Demo>
  );
};

/**
 * Recurring events: every weekday, every other week, ten days but one, the last Friday of each
 * month, and an all-day one monthly. Moving, resizing or deleting an occurrence changes what the
 * select says: the occurrence alone, it and the following ones, or the whole series.
 */
export const Recurring = () => {
  const [scope, setScope] = useState<SeriesScope>("this");
  return (
    <Demo>
      <label style={{ display: "inline-flex", gap: 8, alignItems: "center", marginBottom: 12, fontSize: 14 }}>
        Change
        <select value={scope} onChange={(e) => setScope(e.target.value as SeriesScope)} aria-label="Change">
          <option value="this">this event</option>
          <option value="following">this and following events</option>
          <option value="all">all events</option>
        </select>
      </label>
      <EditableCalendar
        defaultViewValue={new Date(2024, 4, 15)}
        initialEvents={recurringEvents}
        eventAllDayResolver={(event) => event.allDay ?? false}
        seriesScope={scope}
      />
    </Demo>
  );
};

/**
 * The agenda: the events of a month or a week as a list. One of several days is in each of them, a
 * recurring one each time; today is always listed.
 */
export const Agenda = () => {
  const [period, setPeriod] = useState<AgendaPeriod>("month");
  const [emptyDays, setEmptyDays] = useState(false);
  return (
    <Demo>
      <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 12, fontSize: 14 }}>
        <label>
          Lists{" "}
          <select value={period} onChange={(e) => setPeriod(e.target.value as AgendaPeriod)} aria-label="Period">
            <option value="month">a month</option>
            <option value="week">a week</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={emptyDays} onChange={(e) => setEmptyDays(e.target.checked)} /> Empty days
        </label>
      </div>
      <EditableCalendar
        defaultView="agenda"
        defaultViewValue={new Date(2024, 4, 15)}
        initialEvents={agendaEvents}
        eventAllDayResolver={(event) => event.allDay ?? false}
        views={{ agenda: { period, emptyDays } }}
        scrollable
        style={{ height: "calc(100vh - 150px)", minHeight: 360 }}
      />
    </Demo>
  );
};

export const Day = () => (
  <Demo>
    <EditableCalendar defaultView="day" defaultViewValue={new Date(2024, 4, 15)} initialEvents={events} />
  </Demo>
);

export const Month = () => (
  <Demo>
    <EditableCalendar defaultView="month" defaultViewValue={new Date(2024, 4, 15)} initialEvents={events} />
  </Demo>
);

/**
 * Options of the views: the week in 30-minute steps, and the month showing a count of events
 * per day and reporting day clicks.
 */
export const ViewOptions = () => (
  <Demo>
    <EditableCalendar
      defaultViewValue={new Date(2024, 4, 15)}
      initialEvents={events}
      views={{
        week: { timeStep: 30 },
        month: {
          renderDay: (_date, dayItems) =>
            dayItems.length > 0 ? `${dayItems.length} event${dayItems.length > 1 ? "s" : ""}` : null,
          onDayClick: action("onDayClick"),
        },
      }}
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
    Object.fromEntries(Object.entries(LANGUAGES).map(([name, locales]) => [name, create(locales)])),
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

/** A page's column in the calendar's element: the calendar's own width leaves it out. */
const isOwnPart = (child: Element) => child.tagName !== "ASIDE";

/** The calendar's own width, the layout it takes and the one that width calls for, as it changes. */
function SizeReadout({ calendar }: { calendar: HTMLElement | null }) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!calendar) return undefined;
    const read = () => {
      const width = Math.round(getCalendarWidth(calendar, isOwnPart));
      const size = calendar.getAttribute("data-ww-size") ?? "regular";
      const element = Math.round(calendar.getBoundingClientRect().width);
      setText(
        `element ${element}px · own width ${width}px · layout "${size}"` +
          (size === getCalendarSize(width) ? "" : ` (expected "${getCalendarSize(width)}")`)
      );
    };
    const resize = new ResizeObserver(read);
    resize.observe(calendar);
    const mutation = new MutationObserver(read);
    mutation.observe(calendar, { attributes: true, attributeFilter: ["data-ww-size"], childList: true });
    read();
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, [calendar]);
  return <div style={{ margin: "0 0 8px", fontFamily: "ui-monospace, monospace", fontSize: 13 }}>{text}</div>;
}

/**
 * The month picker in a column of the page's, beside the toolbar and the body; the page hides it in
 * a container of 640px or less, and the calendar then has the whole width.
 */
function SidebarColumn({ calendar }: { calendar: HTMLElement | null }) {
  return (
    <>
      <DateNavigator picker={false} />
      {calendar &&
        createPortal(
          <aside className={storyStyles.responsiveSidebar}>
            <DatePicker compact />
          </aside>,
          calendar
        )}
    </>
  );
}

/**
 * The calendar in a container of any width: regular above 900px of its own, compact up to 900px,
 * narrow up to 520px. Its own width leaves out a page's column in it (the sidebar). Wherever the
 * view tabs do not fit in the toolbar's line, whatever the layout, the view list takes their place:
 * how wide they and the heading are depends on the language and the period. Drag the slider or the
 * container's corner, and try another language.
 */
export const Responsive = () => {
  const [width, setWidth] = useState(1000);
  const [language, setLanguage] = useState<LanguageName>("English (US)");
  const [sidebar, setSidebar] = useState(false);
  const [calendar, setCalendar] = useState<HTMLDivElement | null>(null);

  return (
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, marginBottom: 12 }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          Width
          <input type="range" min={280} max={1400} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
          <span style={{ minWidth: 56, fontVariantNumeric: "tabular-nums" }}>{width}px</span>
        </label>
        <label style={{ display: "inline-flex", gap: 8 }}>
          Language
          <select value={language} onChange={(e) => setLanguage(e.target.value as LanguageName)}>
            {Object.keys(LANGUAGES).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label style={{ display: "inline-flex", gap: 8 }}>
          <input type="checkbox" checked={sidebar} onChange={(e) => setSidebar(e.target.checked)} />
          Sidebar
        </label>
      </div>
      <SizeReadout calendar={calendar} />
      {/* the slider's width until the corner is dragged; the slider moved sets it again */}
      <div
        className={storyStyles.responsiveFrame}
        style={{ width, maxWidth: "100%", height: 640, resize: "horizontal", overflow: "hidden" }}
      >
        <DateLocalizationProvider adapter={ADAPTERS["date-fns"][language]}>
          <EditableCalendar
            ref={setCalendar}
            style={{ height: "100%" }}
            scrollable
            defaultViewValue={new Date(2024, 4, 15)}
            initialEvents={events}
            {...(sidebar && { renderDateNavigator: () => <SidebarColumn calendar={calendar} /> })}
          />
        </DateLocalizationProvider>
      </div>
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
  hourHeight: number;
  startWeek: number;
  hourMin: number;
  hourMax: number;
  hideMinMaxTime: boolean;
  scrollable: boolean;
  disabled: boolean;
  disableWeekends: boolean;
};

/** Every prop as a control. Changing the view or the first day of the week remounts the calendar. */
export const Playground: Story<PlaygroundArgs> = ({
  view,
  startWeek,
  hourMin,
  hourMax,
  disableWeekends,
  timeStep,
  hourHeight,
  hideMinMaxTime,
  ...args
}) => (
  <Demo>
    <EditableCalendar
      key={`${view}-${startWeek}`}
      {...args}
      defaultView={view}
      views={{
        day: { timeStep, hourHeight, hideMinMaxTime },
        week: { timeStep, hourHeight, hideMinMaxTime },
        month: { timeStep },
      }}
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
  hourHeight: 60,
  startWeek: 1,
  hourMin: 0,
  hourMax: 24,
  hideMinMaxTime: false,
  scrollable: false,
  disabled: false,
  disableWeekends: false,
};

Playground.argTypes = {
  view: { options: ["day", "week", "month", "year", "agenda"], control: { type: "radio" } },
  timeStep: { options: [5, 10, 15, 30, 60], control: { type: "select" } },
  hourHeight: { control: { type: "range", min: 30, max: 120, step: 2 } },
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
      views={{ day: { hideMinMaxTime: true }, week: { hideMinMaxTime: true } }}
    />
  </Demo>
);

/**
 * `allowAcrossMidnight={false}` keeps an event within its day: its bottom edge stops at midnight,
 * and in the month view an event at a time of day is not stretched into other days.
 */
export const WithinOneDay = () => (
  <Demo>
    <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} allowAcrossMidnight={false} />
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
        <EditableCalendar
          defaultViewValue={MAY_15}
          initialEvents={events}
          views={{ day: { timeStep }, week: { timeStep }, month: { timeStep } }}
        />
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
      <EditableCalendar
        style={{ height: 1000 }}
        defaultView="month"
        defaultViewValue={MAY_15}
        initialEvents={initialEvents}
      />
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
    <EditableCalendar defaultViewValue={MAY_15} initialEvents={events} pointerPreviewFormat={formatPreview} />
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
function renderThemedEvent(item: Event, view: CalendarView, part: EventPart) {
  if (view === "month") {
    return item.title;
  }

  return (
    <div
      className={storyStyles.card}
      style={{
        borderStyle: "solid",
        borderColor: "var(--ww-event-border)",
        ...cardEdges(part),
        background: "var(--ww-event-bg)",
        color: "var(--ww-event-text)",
      }}
    >
      <div className={storyStyles.card__head}>
        <span style={{ ...ellipsisStyle, flex: 1, fontWeight: 600 }}>{item.title}</span>
      </div>
      <div className={storyStyles.card__time}>
        {formatTime(occurrenceTimes(item, part).start)} – {formatTime(occurrenceTimes(item, part).end)}
      </div>
    </div>
  );
}

/** The optional themes, a class on the calendar or any ancestor; `--ww-*` variables on top. */
const THEMES: Record<string, { className?: string; style?: CSSProperties }> = {
  Indigo: {},
  Fjord: { className: "ww-theme-fjord" },
  Paper: { className: "ww-theme-paper" },
  Midnight: { className: "ww-theme-midnight" },
  "Custom variables": {
    style: {
      "--ww-accent": "#7c3aed",
      "--ww-accent-soft": "#f1ebff",
      "--ww-now": "#f97316",
      "--ww-event-bg": "#ede9fe",
      "--ww-event-border": "#ddd6fe",
      "--ww-event-text": "#4c1d95",
      "--ww-radius": "8px",
    } as CSSProperties,
  },
};

/** Theming: a ready theme (`@weekwise/react/themes/<name>.css`) or `--ww-*` CSS variables. */
export const Theming = () => {
  const [theme, setTheme] = useState("Fjord");
  const [dark, setDark] = useState(false);
  const { className, style } = THEMES[theme] ?? {};

  return (
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <div style={{ display: "flex", gap: 16, marginBottom: 12 }}>
        <label style={{ display: "inline-flex", gap: 8 }}>
          Theme
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            {Object.keys(THEMES).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label style={{ display: "inline-flex", gap: 8 }}>
          <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} />
          Dark
        </label>
      </div>
      {/* Midnight sets its own color-scheme, so the class goes inside the one chosen here */}
      <div style={{ colorScheme: dark ? "dark" : "light" }}>
        <div className={className}>
          <Demo>
            <EditableCalendar
              style={style}
              defaultViewValue={MAY_15}
              initialEvents={events}
              renderEvent={renderThemedEvent}
            />
          </Demo>
        </div>
      </div>
    </div>
  );
};

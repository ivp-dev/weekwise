import { de } from "date-fns/locale/de";
import { enGB } from "date-fns/locale/en-GB";
import { enUS } from "date-fns/locale/en-US";
import { fr } from "date-fns/locale/fr";
import { ru } from "date-fns/locale/ru";
import { zhCN } from "date-fns/locale/zh-CN";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import {
  agendaView,
  createCalendar,
  createCalendarBase,
  dayView,
  excludeOccurrence,
  monthView,
  weekView,
  yearView,
  type CalendarOptions,
  type CalendarView,
  type Recurrence,
  type ResourceKey,
} from "@weekwise/dom";
import "@weekwise/dom/themes/fjord.css";
import "@weekwise/dom/themes/paper.css";
import "@weekwise/dom/themes/midnight.css";

type DemoEvent = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  kind?: "meeting";
  allDay?: boolean;
  rule?: Recurrence;
  resources?: ResourceKey[];
};

// Query parameters configure the demo for e2e tests: ?view=month&timeFrame&static&disabled&empty&locale=ru,
// ?year for every view by createCalendarBase, ?allDay for all-day events in a row
// above the timeline, ?recurring for Gym every day at 07:00 from three days ago, but tomorrow,
// ?resources for a column for each of three people and a room, in the week ?resources=byResource for
// each one's whole week in place of the days split among them,
// ?days for events around a weekend, ?days=3 for three days in a row in place of the week, ?hideWeekends,
// ?agenda for a list of events around 15 May 2024, ?agenda=week for a week of it, &emptyDays,
// ?theme=fjord|paper|midnight for a ready theme
const params = new URLSearchParams(location.search);

const at = (dayOffset: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
};

const resourceEvents = (): DemoEvent[] => [
  { id: "r1", title: "Check-up", start: at(0, 9), end: at(0, 10), resources: ["anna"] },
  { id: "r2", title: "Planning", start: at(0, 11), end: at(0, 12), resources: ["anna", "boris", "room"] },
  { id: "r3", title: "X-ray", start: at(0, 9, 30), end: at(0, 10, 30), resources: ["boris"] },
  { id: "r4", title: "Massage", start: at(0, 13), end: at(0, 14, 30), resources: ["vera"] },
  { id: "r5", title: "Call back", start: at(0, 15), end: at(0, 15, 30) },
  { id: "r6", title: "Night shift", start: at(0, 22), end: at(1, 6), resources: ["vera"] },
  { id: "r7", title: "Holiday", start: at(0, 0), end: at(2, 0), allDay: true, resources: ["vera"] },
  { id: "r8", title: "On duty", start: at(0, 0), end: at(1, 0), allDay: true, resources: ["anna"] },
];

const weekendEvents = (): DemoEvent[] => {
  // Friday 17 May 2024
  const may = (day: number, hour = 0) => new Date(2024, 4, day, hour);
  return [
    { id: "w1", title: "Review", start: may(17, 10), end: may(17, 11) },
    { id: "w2", title: "Trip", start: may(17), end: may(21), allDay: true },
    { id: "w3", title: "Migration", start: may(17, 13), end: may(20, 8) },
    { id: "w4", title: "Hike", start: may(18, 10), end: may(18, 14) },
  ];
};

const agendaEvents = (): DemoEvent[] => {
  // Wednesday 15 May 2024
  const may = (day: number, hour = 0, minute = 0) => new Date(2024, 4, day, hour, minute);
  return [
    { id: "a1", title: "Dentist", start: may(3, 11), end: may(3, 12) },
    { id: "a2", title: "Workshop", start: may(8, 14), end: may(8, 16) },
    { id: "a3", title: "Client call", start: may(15, 9, 30), end: may(15, 10, 30), kind: "meeting" },
    { id: "a4", title: "Design review", start: may(15, 14), end: may(15, 15) },
    { id: "a5", title: "Night shift", start: may(16, 22), end: may(17, 6) },
    { id: "a6", title: "Trip", start: may(20), end: may(24), allDay: true },
    { id: "a7", title: "Interview", start: may(21, 14), end: may(21, 15, 30) },
    { id: "a8", title: "Demo", start: may(30, 16), end: may(30, 17) },
    {
      id: "a9",
      title: "Planning",
      start: may(6, 10),
      end: may(6, 11),
      rule: { frequency: "weekly" } satisfies Recurrence,
    },
  ];
};

let events: DemoEvent[] = params.has("empty")
  ? []
  : params.has("agenda")
    ? agendaEvents()
    : params.has("days")
      ? weekendEvents()
      : params.has("resources")
        ? resourceEvents()
        : [
            { id: "1", title: "Standup", start: at(0, 9), end: at(0, 9, 30), kind: "meeting" },
            { id: "2", title: "Design review", start: at(1, 11), end: at(1, 12, 30) },
            { id: "3", title: "Lunch", start: at(1, 12), end: at(1, 13) },
            { id: "4", title: "Focus time", start: at(-1, 14), end: at(-1, 16) },
            ...(params.has("allDay")
              ? [
                  { id: "5", title: "Holiday", start: at(0, 0), end: at(1, 0), allDay: true },
                  { id: "6", title: "Conference", start: at(1, 0), end: at(3, 0), allDay: true },
                ]
              : []),
            // across midnight: drawn in both days it reaches
            ...(params.has("night") ? [{ id: "8", title: "Night deploy", start: at(-1, 22), end: at(0, 2) }] : []),
            ...(params.has("recurring")
              ? [
                  {
                    id: "7",
                    title: "Gym",
                    start: at(-3, 7),
                    end: at(-3, 8),
                    rule: { frequency: "daily", exclude: [at(1, 7)] } satisfies Recurrence,
                  },
                ]
              : []),
          ];

/** Callback log, read by e2e tests. */
const log: unknown[] = [];
Object.assign(window, { __weekwiseLog: log });

/** The adapter's locale drives both dates and interface text. */
const locales = { "en-GB": enGB, "en-US": enUS, ru, de, fr, "zh-CN": zhCN };
type LocaleCode = keyof typeof locales;
const adapterFor = (code: string) => new DateFnsAdapter({ locale: locales[code as LocaleCode] ?? enGB });

/** A theme class on the body: the calendar and the page around it take its colours. */
const themeSelect = document.getElementById("theme") as HTMLSelectElement;
const applyTheme = () => {
  document.body.className = themeSelect.value ? `ww-theme-${themeSelect.value}` : "";
};
themeSelect.value = params.get("theme") ?? "";
applyTheme();
themeSelect.addEventListener("change", applyTheme);

const languageSelect = document.getElementById("language") as HTMLSelectElement;
languageSelect.value = params.get("locale") ?? "en-GB";
languageSelect.addEventListener("change", () => {
  calendar.update({ adapter: adapterFor(languageSelect.value) });
});

const options: CalendarOptions<DemoEvent> = {
  adapter: adapterFor(languageSelect.value),
  items: events,
  view: (params.get("view") as CalendarView | null) ?? "week",
  scrollable: !params.has("static"),
  disabled: params.has("disabled"),
  timeFrame: params.has("timeFrame") ? { hourMin: 8, hourMax: 20 } : undefined,
  eventKeyResolver: (event) => event.id,
  eventTimeFrameResolver: (event) => ({ start: event.start, end: event.end }),
  eventAllDayResolver: ["allDay", "resources", "days", "agenda"].some((name) => params.has(name))
    ? (event) => event.allDay ?? false
    : undefined,
  hiddenDays: params.has("hideWeekends") ? [0, 6] : undefined,
  ...(params.has("days") && {
    viewValue: new Date(2024, 4, 17),
    views: { week: { days: Number(params.get("days")) || undefined } },
  }),
  ...(params.has("agenda") && {
    view: "agenda",
    viewValue: new Date(2024, 4, 15),
    views: {
      agenda: { period: params.get("agenda") === "week" ? "week" : "month", emptyDays: params.has("emptyDays") },
    },
  }),
  eventRecurrenceResolver: (event) => event.rule,
  ...(params.has("resources") && {
    resources: [
      { id: "anna", title: "Anna" },
      { id: "boris", title: "Boris" },
      { id: "vera", title: "Vera" },
      { id: "room", title: "Room 2" },
    ],
    eventResourceResolver: (event: DemoEvent) => event.resources,
    views: {
      day: { resources: true },
      week: { resources: params.get("resources") === "byResource" ? "byResource" : "byDay" },
    },
  }),
  renderEvent: (event, _view, { preview }) => {
    // while an event is moved or resized, its time there too
    const text =
      preview && !preview.allDay
        ? `${event.title} · ${preview.start.toTimeString().slice(0, 5)}–${preview.end.toTimeString().slice(0, 5)}`
        : event.title;
    if (event.kind !== "meeting") return text;
    // the calendar's card in the colors of a meeting
    const card = document.createElement("div");
    card.className = "ww-event-card event--meeting";
    card.textContent = text;
    return card;
  },
  onEventChange(event, start, end, { allDay, occurrence, resources }) {
    log.push({
      type: "change",
      id: event.id,
      start: start.toISOString(),
      end: end.toISOString(),
      allDay,
      occurrence: occurrence?.index,
      resources,
    });
    // one occurrence of a series: it leaves the series, as an event of its own
    events = occurrence
      ? events.flatMap((item) =>
          item.id === event.id && item.rule
            ? [
                { ...item, rule: excludeOccurrence(item.rule, occurrence.start) },
                { ...item, id: `${item.id}-${occurrence.index}`, start, end, allDay, rule: undefined },
              ]
            : [item]
        )
      : events.map((item) => (item.id === event.id ? { ...item, start, end, allDay, resources } : item));
    calendar.update({ items: events });
  },
  onEventCreate(start, end, { allDay, resources }) {
    log.push({ type: "create", start: start.toISOString(), end: end.toISOString(), allDay, resources });
    events = [...events, { id: String(Date.now()), title: "New event", start, end, allDay, resources }];
    calendar.update({ items: events });
  },
  onEventEdit(event, occurrence) {
    log.push({ type: "edit", id: event.id, occurrence: occurrence?.index });
  },
  onEventDelete(event, occurrence) {
    log.push({ type: "delete", id: event.id, occurrence: occurrence?.index });
    events = occurrence
      ? events.map((item) =>
          item.id === event.id && item.rule ? { ...item, rule: excludeOccurrence(item.rule, occurrence.start) } : item
        )
      : events.filter((item) => item.id !== event.id);
    calendar.update({ items: events });
  },
  onChangeView: (view) => log.push({ type: "view", view }),
  // `?sidebar`: the heading alone, and the date picker in a column beside the calendar;
  // `?sidebar=offcanvas`: a button before the heading, and the date picker in a drawer
  renderDateNavigator: params.has("sidebar")
    ? ({ dateNavigator, datePicker }) => {
        const offcanvas = params.get("sidebar") === "offcanvas";
        const drawer = document.createElement("dialog");
        const close = () => drawer.close();
        // the date picker between a button and a list of calendars
        const button = document.createElement("button");
        button.type = "button";
        button.className = "demo-new-event";
        button.textContent = "New event";
        button.addEventListener("click", () => {
          close();
          calendar.setView("day");
        });
        const list = document.createElement("div");
        list.className = "demo-calendars";
        list.innerHTML =
          "<span>Calendars</span>" +
          ["Work", "Team", "Personal"].map((name) => `<label><input type="checkbox" checked> ${name}</label>`).join("");
        sidebarPanel.append(button, datePicker({ compact: true, onPick: close }), list);
        if (!offcanvas) return dateNavigator({ picker: false });

        // a <dialog>: closes on Escape, a press beside it and a date picked
        drawer.className = "demo-drawer";
        drawer.setAttribute("aria-label", "Calendars");
        drawer.append(sidebarPanel);
        drawer.addEventListener("click", (event) => {
          if (event.target === drawer) close();
        });
        sidebarPanel = drawer;
        const open = document.createElement("button");
        open.type = "button";
        open.className = "demo-menu";
        open.setAttribute("aria-label", "Calendars");
        open.textContent = "☰";
        open.addEventListener("click", () => drawer.showModal());
        const content = document.createDocumentFragment();
        content.append(open, dateNavigator());
        return content;
      }
    : undefined,
};

// the page's column, or its drawer: put in the calendar's element, for its theme and font
let sidebarPanel: HTMLElement = Object.assign(document.createElement("aside"), { className: "demo-sidebar" });

const container = document.getElementById("calendar")!;
const calendar = params.has("year")
  ? createCalendarBase<DemoEvent>(container, {
      ...options,
      views: { day: dayView(), week: weekView(), month: monthView(), year: yearView(), agenda: agendaView() },
    })
  : createCalendar<DemoEvent>(container, options);

if (params.has("sidebar")) calendar.element.prepend(sidebarPanel);

Object.assign(window, { calendar });

/**
 * A minimal MCP Apps host to develop and test the calendar view: it loads the view into a
 * sandboxed iframe like Claude or ChatGPT do, hands it a show_calendar result and shows the
 * message the view sends as the user's next chat message.
 *
 *   pnpm --filter @weekwise/mcp dev:host
 */
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

import type { CalendarViewData } from "../src/calendar/data";
import { getCalendarViewHtml } from "../src/calendar/html";

// ?theme=dark&locale=ru: the host's theme and the language the model asked for (and ?temporal=none below);
// ?pick=days: days proposed for an offsite instead of times, ?view=month to open on the month;
// ?people: the events of several people, ?people&days three days of them; ?pick=none: only the events
const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";

/** What show_calendar returns for: busy Tuesday morning, two proposals that afternoon. */
const data: CalendarViewData = {
  title: "Design review with Anna",
  timeZone: "Europe/Berlin",
  locale: params.get("locale") ?? "en-GB",
  pick: "time",
  view: "week",
  timeStep: 15,
  date: "2026-12-08",
  hours: { from: 8, to: 19 },
  workingDays: [1, 2, 3, 4, 5],
  events: [
    {
      id: "standup",
      title: "Standup",
      start: "2026-12-08T09:00:00+01:00",
      end: "2026-12-08T09:30:00+01:00",
      allDay: false,
    },
    {
      id: "planning",
      title: "Planning",
      start: "2026-12-08T10:00:00+01:00",
      end: "2026-12-08T12:00:00+01:00",
      allDay: false,
    },
    {
      id: "lunch",
      title: "Lunch",
      start: "2026-12-09T12:00:00+01:00",
      end: "2026-12-09T13:00:00+01:00",
      allDay: false,
    },
    {
      id: "offsite",
      title: "Offsite",
      start: "2026-12-10T00:00:00+01:00",
      end: "2026-12-11T00:00:00+01:00",
      allDay: true,
    },
  ],
  proposals: [
    {
      id: "proposal-1",
      start: "2026-12-08T14:00:00+01:00",
      end: "2026-12-08T15:00:00+01:00",
      label: "08/12/2026, 14:00 - 15:00",
    },
    {
      id: "proposal-2",
      start: "2026-12-09T15:00:00+01:00",
      end: "2026-12-09T16:00:00+01:00",
      label: "09/12/2026, 15:00 - 16:00",
    },
  ],
};

/** What show_calendar returns when days are picked: two days for an offsite, or one more day. */
const daysData: CalendarViewData = {
  ...data,
  title: "Team offsite",
  pick: "days",
  view: params.get("view") === "month" ? "month" : "week",
  proposals: [
    {
      id: "proposal-1",
      start: "2026-12-08T00:00:00+01:00",
      end: "2026-12-10T00:00:00+01:00",
      label: "8 December 2026 – 9 December 2026",
    },
    {
      id: "proposal-2",
      start: "2026-12-11T00:00:00+01:00",
      end: "2026-12-12T00:00:00+01:00",
      label: "11 December 2026",
    },
  ],
};

/**
 * What show_calendar returns for recurring busy time: focus time every weekday morning, partly
 * before the hours shown and cancelled on Wednesday 16 December, and a weekly 1:1 on Thursdays
 * that began the week before; a proposal over the 1:1 the week after.
 */
const recurringData: CalendarViewData = {
  ...data,
  title: "Catch-up",
  date: "2026-12-14",
  events: [
    {
      id: "focus",
      title: "Focus",
      start: "2026-12-07T07:30:00+01:00",
      end: "2026-12-07T08:30:00+01:00",
      allDay: false,
      rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
      exclude: ["2026-12-16T07:30:00+01:00"],
    },
    {
      id: "one-on-one",
      title: "1:1",
      start: "2026-12-03T15:00:00+01:00",
      end: "2026-12-03T16:00:00+01:00",
      allDay: false,
      rrule: "FREQ=WEEKLY",
      exclude: [],
    },
  ],
  proposals: [
    {
      id: "proposal-1",
      start: "2026-12-17T15:30:00+01:00",
      end: "2026-12-17T16:30:00+01:00",
      label: "17/12/2026, 15:30 - 16:30",
    },
  ],
};

const berlin = (day: number, from: string, to: string) => ({
  start: `2026-12-${String(day).padStart(2, "0")}T${from}:00+01:00`,
  end: `2026-12-${String(day).padStart(2, "0")}T${to}:00+01:00`,
  allDay: false,
});

/** What show_calendar returns for several people: Clara is free all Tuesday, the standup is everyone's. */
const peopleData: CalendarViewData = {
  ...data,
  view: params.has("days") ? "week" : "day",
  ...(params.has("days") && { days: 3, hiddenDays: [0, 6], date: "2026-12-10" }),
  people: ["Anna", "Ben", "Clara"],
  events: [
    { id: "standup", title: "Standup", ...berlin(8, "09:00", "09:30") },
    { id: "planning", title: "Planning", ...berlin(8, "10:00", "12:00"), who: ["Anna", "Ben"] },
    { id: "call", title: "Client call", ...berlin(8, "14:30", "15:30"), who: ["Ben"] },
    { id: "review", title: "Review", ...berlin(11, "10:00", "11:00"), who: ["Anna"] },
  ],
};

/** What show_calendar returns with nothing to pick; ?pick=none&view=agenda to open on another view. */
const shownData: CalendarViewData = {
  ...data,
  title: "Your week",
  pick: "none",
  view: (["day", "week", "month", "agenda"] as const).find((view) => view === params.get("view")) ?? "week",
  events: [
    ...data.events,
    { id: "run", title: "Run", ...berlin(8, "06:30", "07:15") },
    {
      id: "focus",
      title: "Focus",
      ...berlin(7, "13:00", "14:00"),
      rrule: "FREQ=WEEKLY;BYDAY=MO,TH,FR",
      exclude: [],
    },
  ],
  proposals: [],
};

const pages: Record<string, CalendarViewData> = { days: daysData, none: shownData };

const chat = document.getElementById("chat");
if (!chat) throw new Error("The host page needs #chat.");

/** Messages the view sent, for the end-to-end tests. */
const messages: string[] = [];
Object.assign(window, { __messages: messages });

const iframe = document.createElement("iframe");
// as hosts do: scripts run, but the view gets no access to the host page
iframe.sandbox.add("allow-scripts");
// ?temporal=none: a browser without Temporal, where the view brings the polyfill
const withoutTemporal = params.get("temporal") === "none";
iframe.srcdoc = withoutTemporal
  ? getCalendarViewHtml().replace(
      "<head>",
      "<head><script>delete globalThis.Temporal; window.__noTemporal = true;</script>"
    )
  : getCalendarViewHtml();
iframe.style.height = "640px";
chat.append(iframe);

const contentWindow = iframe.contentWindow;
if (!contentWindow) throw new Error("The iframe has no window.");

document.documentElement.dataset.theme = theme;
const bridge = new AppBridge(
  null,
  { name: "weekwise test host", version: "1.0.0" },
  { openLinks: {}, logging: {} },
  { hostContext: { theme } }
);

bridge.oninitialized = () => {
  void bridge.sendToolInput({ arguments: {} });
  void bridge.sendToolResult({
    content: [{ type: "text", text: "Showing the calendar." }],
    structuredContent: {
      ...(pages[params.get("pick") ?? ""] ??
        (params.has("recurring") ? recurringData : params.has("people") ? peopleData : data)),
    },
  });
};

// AppBridge handler setter, not a DOM event
// oxlint-disable-next-line unicorn/prefer-add-event-listener
bridge.onmessage = async ({ content }) => {
  for (const block of content) {
    if (block.type !== "text") continue;
    messages.push(block.text);
    const bubble = document.createElement("div");
    bubble.className = "bubble bubble--user";
    bubble.textContent = block.text;
    chat.append(bubble);
  }
  return {};
};

bridge.onsizechange = ({ height }) => {
  if (height) iframe.style.height = `${height}px`;
};

await bridge.connect(new PostMessageTransport(contentWindow, contentWindow));

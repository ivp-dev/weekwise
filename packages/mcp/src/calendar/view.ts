/**
 * The calendar view of `show_calendar`, running in the host's sandboxed iframe. It renders the
 * events and proposals with @weekwise/dom and sends the time the user confirms to the
 * conversation as their message.
 */
import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import "@weekwise/adapter-temporal/polyfill";
import { TemporalAdapter } from "@weekwise/adapter-temporal";
import { formatTimelineRange } from "@weekwise/core";
import { createCalendar, type CalendarInstance } from "@weekwise/dom";

import { formatChoiceMessage, type CalendarViewData } from "./data";
import { getViewStrings } from "./strings";
import "@weekwise/dom/styles.css";
import "./view.css";

interface Item {
  id: string;
  /** Busy time is shown but cannot be moved; candidates are what the user picks from. */
  kind: "busy" | "candidate";
  title: string;
  start: Temporal.ZonedDateTime;
  end: Temporal.ZonedDateTime;
}

function getRoot(): HTMLElement {
  const node = document.getElementById("app");
  if (!node) throw new Error("The view needs an element with the id app.");
  return node;
}

const root = getRoot();

const app = new App({ name: "weekwise calendar", version: "1.0.0" });

let calendar: CalendarInstance<Item, Temporal.ZonedDateTime> | undefined;

app.ontoolresult = (result) => {
  if (result.isError || !result.structuredContent) return;
  render(result.structuredContent as unknown as CalendarViewData);
};

/** Follows the host's light or dark theme, colors and fonts. */
function applyHostContext(context: McpUiHostContext | undefined): void {
  // a host that names no theme: the system's, so that the frame matches the page around it
  applyDocumentTheme(context?.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
  if (context?.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
}

applyHostContext(undefined);
// the notification carries only what changed; the merged context is on the app
app.onhostcontextchanged = () => applyHostContext(app.getHostContext());

// an IIFE bundle: no top-level await
app
  .connect()
  .then(() => applyHostContext(app.getHostContext()))
  .catch((error: unknown) => console.error("weekwise calendar: cannot connect to the host", error));

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = ""
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function render(data: CalendarViewData): void {
  calendar?.destroy();
  root.replaceChildren();

  // the shown zone, not the viewer's: the agent gets its times back in the zone it sent
  const adapter = new TemporalAdapter({ timeZone: data.timeZone, locale: data.locale });
  const t = getViewStrings(data.locale);

  let items: Item[] = [
    ...data.events.map((event): Item => ({
      id: event.id,
      kind: "busy",
      title: event.title,
      start: adapter.parseISO(event.start),
      end: adapter.parseISO(event.end),
    })),
    ...data.proposals.map((proposal): Item => ({
      id: proposal.id,
      kind: "candidate",
      title: t.proposed,
      start: adapter.parseISO(proposal.start),
      end: adapter.parseISO(proposal.end),
    })),
  ];
  let selectedId: string | undefined = data.proposals[0]?.id;
  let created = 0;
  let sent = false;

  const header = element("header", "wwa-header");
  if (data.title) header.append(element("h1", "wwa-title", data.title));
  header.append(element("p", "wwa-hint", `${t.hint} ${data.timeZone}`));

  const stage = element("div", "wwa-calendar");
  const footer = element("footer", "wwa-footer");
  const choice = element("p", "wwa-choice");
  const confirm = element("button", "wwa-confirm", t.confirm);
  confirm.type = "button";
  footer.append(choice, confirm);
  root.append(header, stage, footer);

  const { from, to } = data.hours;
  /** Busy time shown within the visible hours, so that a busy day or morning keeps its title in view. */
  const clampToHours = (item: Item) => {
    const firstDay = adapter.getStartOfDay(item.start);
    const lastDay = adapter.getStartOfDay(adapter.addMinutes(item.end, -1));
    const dayStart = adapter.setHours(firstDay, from);
    const dayEnd = to === 24 ? adapter.addDays(lastDay, 1) : adapter.setHours(lastDay, to);
    const start =
      adapter.isBefore(item.start, dayStart) && adapter.isBefore(dayStart, item.end) ? dayStart : item.start;
    const end = adapter.isAfter(item.end, dayEnd) && adapter.isAfter(dayEnd, start) ? dayEnd : item.end;
    return { start, end };
  };
  const isWholeDays = (item: Item) =>
    adapter.isEqual(item.start, adapter.getStartOfDay(item.start)) &&
    adapter.isEqual(item.end, adapter.getStartOfDay(item.end));

  const dayFormat = new Intl.DateTimeFormat(data.locale, {
    weekday: "short",
    day: "numeric",
    month: "long",
    timeZone: data.timeZone,
  });
  const hoursFormat = new Intl.NumberFormat(data.locale, { style: "unit", unit: "hour", unitDisplay: "short" });
  const minutesFormat = new Intl.NumberFormat(data.locale, { style: "unit", unit: "minute", unitDisplay: "short" });
  /** "2 h 15 min", "2 ч 15 мин". */
  const formatDuration = (minutes: number) =>
    [
      minutes >= 60 ? hoursFormat.format(Math.floor(minutes / 60)) : "",
      minutes % 60 > 0 ? minutesFormat.format(minutes % 60) : "",
    ]
      .filter(Boolean)
      .join(" ");
  /** "Fri 11 December · 09:30–11:45"; a time over midnight names both days. */
  const formatChoice = (item: Item) => {
    if (!adapter.isSameDay(item.start, adapter.addMinutes(item.end, -1))) {
      return formatTimelineRange(adapter, item.start, item.end);
    }
    const day = dayFormat.format(adapter.toMillis(item.start));
    const range = `${adapter.format(item.start, "timeShort")}–${adapter.format(item.end, "timeShort")}`;
    return `${day.charAt(0).toLocaleUpperCase(data.locale)}${day.slice(1)} · ${range}`;
  };

  const selected = () => items.find((item) => item.id === selectedId);
  const conflicts = (candidate: Item) =>
    items.filter(
      (item) =>
        item.kind === "busy" &&
        adapter.isBefore(item.start, candidate.end) &&
        adapter.isBefore(candidate.start, item.end)
    );

  const refresh = () => {
    calendar?.update({ items });
    const current = selected();
    if (!current) {
      choice.textContent = t.pickTime;
      confirm.disabled = true;
      return;
    }
    const overlap = conflicts(current);
    choice.replaceChildren(
      element("span", "wwa-choice-time", formatChoice(current)),
      element(
        "span",
        "wwa-choice-duration",
        ` · ${formatDuration(adapter.getDifferenceInMinutes(current.end, current.start))}`
      )
    );
    if (overlap.length > 0) {
      choice.append(element("span", "wwa-warning", ` · ${t.overlaps(overlap.map((item) => item.title).join(", "))}`));
    }
    confirm.disabled = sent;
  };

  /** The day the calendar shows: where it returns from the month view. */
  let shownValue = adapter.parseISO(data.date);

  calendar = createCalendar<Item, Temporal.ZonedDateTime>(stage, {
    adapter,
    items,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) =>
      item.kind === "busy" ? clampToHours(item) : { start: item.start, end: item.end },
    renderEvent: (item) => {
      // as many lines as the event has room for: whole lines, never half a time
      const minutes = adapter.getDifferenceInMinutes(item.end, item.start);
      const lines = minutes < 60 ? " wwa-event--one-line" : minutes < 120 ? " wwa-event--two-lines" : "";
      const content = element("span", `wwa-event${lines}`);
      if (isWholeDays(item)) content.append(element("span", "wwa-event-time", t.allDay));
      else {
        // start and end on one line; a narrow day puts the end under the start
        const range = element("span", "wwa-event-range");
        range.append(
          element("span", "", adapter.format(item.start, "timeShort")),
          element("span", "", `–${adapter.format(item.end, "timeShort")}`)
        );
        content.append(range);
      }
      // below the time: what the busy time is, or how long a proposed time lasts
      if (item.kind === "busy") content.append(element("span", "wwa-event-detail", item.title));
      else if (minutes >= 90 && !isWholeDays(item))
        content.append(element("span", "wwa-event-detail", formatDuration(minutes)));
      return content;
    },
    eventClassName: (item) =>
      item.kind === "busy" ? "wwa-busy" : item.id === selectedId ? "wwa-candidate wwa-selected" : "wwa-candidate",
    view: data.view,
    timeStep: data.timeStep,
    viewValue: shownValue,
    timeFrame: { hourMin: data.hours.from, hourMax: data.hours.to },
    // only the hours the agent chose: the rest of the day is not what the user picks from
    hideMinMaxTime: true,
    // the month view cannot pick a time of day: its double-click and stretching work in whole days
    onChangeView: (view) => {
      if (view !== "month") return;
      // after the switch, before the page is painted: back to the week the user saw
      const week = shownValue;
      queueMicrotask(() => calendar?.update({ view: "week", viewValue: week }));
    },
    onChangeViewValue: (value, view) => {
      if (view !== "month") shownValue = value;
    },
    // days off: no time to draw or drop there
    getIsDayDisabled: (date) => !data.workingDays.includes(adapter.getWeekDay(date)),
    scrollable: true,
    onEventChange: (item, start, end) => {
      // busy time is the user's real calendar: it stays where it is
      if (item.kind === "candidate" && !sent) {
        items = items.map((other) => (other.id === item.id ? { ...other, start, end } : other));
        selectedId = item.id;
      }
      refresh();
    },
    onEventCreate: (start, end) => {
      if (sent) return;
      created += 1;
      const id = `own-${created}`;
      items = [...items, { id, kind: "candidate", title: t.ownTime, start, end }];
      selectedId = id;
      refresh();
    },
    onEventEdit: (item) => {
      if (item.kind === "candidate" && !sent) selectedId = item.id;
      refresh();
    },
    onEventDelete: (item) => {
      if (item.kind !== "candidate" || sent) return;
      items = items.filter((other) => other.id !== item.id);
      if (selectedId === item.id) selectedId = items.find((other) => other.kind === "candidate")?.id;
      refresh();
    },
  });

  confirm.addEventListener("click", () => {
    const current = selected();
    if (!current || sent) return;
    sent = true;
    confirm.disabled = true;
    confirm.textContent = t.chosen;
    // the choice is made: nothing to move any more
    calendar?.update({ disabled: true });
    const message = formatChoiceMessage(
      t.choice(formatTimelineRange(adapter, current.start, current.end)),
      { start: adapter.toISO(current.start), end: adapter.toISO(current.end) },
      data.timeZone
    );
    void app.sendMessage({ role: "user", content: [{ type: "text", text: message }] });
  });

  refresh();
}

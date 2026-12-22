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
import {
  formatTimelineRange,
  getOccurrences,
  moveRecurrence,
  parseRecurrenceRule,
  type EventOccurrence,
  type Recurrence,
} from "@weekwise/core";
import {
  agendaView,
  createCalendarBase,
  dayView,
  isWholeDays,
  monthView,
  weekView,
  yearView,
  type CalendarBaseInstance,
  type CalendarView,
  type WeekDay,
} from "@weekwise/dom";

import { formatChoiceMessage, formatDaysChoiceMessage, type CalendarViewData } from "./data";
import { getViewStrings } from "./strings";
import "@weekwise/dom/styles.css";
import "./view.css";

interface Item {
  id: string;
  /**
   * Busy time is shown but cannot be moved; candidates are what the user picks from. An event is
   * one to look at, where there is nothing to pick.
   */
  kind: "busy" | "candidate" | "event";
  title: string;
  start: Temporal.ZonedDateTime;
  end: Temporal.ZonedDateTime;
  /**
   * Whole days, shown in the row above the hours and as bars in the month: a busy holiday, or
   * days proposed when days are picked.
   */
  allDay: boolean;
  /** Whose time it takes, with people shown; everyone's without it. */
  who?: string[];
  /** How busy time repeats: `start` and `end` are then its first occurrence. */
  rule?: Recurrence<Temporal.ZonedDateTime>;
  /** The rule from where the calendar shows the first occurrence, its start kept within the hours. */
  shownRule?: Recurrence<Temporal.ZonedDateTime>;
}

/** Busy time on a day or over a proposed time: an event, or one occurrence of a recurring one. */
interface Busy {
  item: Item;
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

let calendar: CalendarBaseInstance<Item, Temporal.ZonedDateTime> | undefined;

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
  // whole days are picked, not a time: proposals are bars in the row above the hours
  const pickDays = data.pick === "days";
  // nothing to pick: the calendar only shows the events
  const readOnly = data.pick === "none";
  const { people = [] } = data;

  const { from, to } = data.hours;
  /** Busy time shown within the visible hours, so that a busy day or morning keeps its title in view. */
  const clampToHours = (item: Pick<Item, "start" | "end">) => {
    const firstDay = adapter.getStartOfDay(item.start);
    const lastDay = adapter.getStartOfDay(adapter.addMinutes(item.end, -1));
    const dayStart = adapter.setHours(firstDay, from);
    const dayEnd = to === 24 ? adapter.addDays(lastDay, 1) : adapter.setHours(lastDay, to);
    const start =
      adapter.isBefore(item.start, dayStart) && adapter.isBefore(dayStart, item.end) ? dayStart : item.start;
    const end = adapter.isAfter(item.end, dayEnd) && adapter.isAfter(dayEnd, start) ? dayEnd : item.end;
    return { start, end };
  };

  let items: Item[] = [
    ...data.events.map((event): Item => {
      const start = adapter.parseISO(event.start);
      const end = adapter.parseISO(event.end);
      // midnight to midnight is a whole day too, flagged or not
      const allDay = event.allDay || isWholeDays(adapter, start, end);
      const item: Item = {
        id: event.id,
        kind: readOnly ? "event" : "busy",
        title: event.title,
        start,
        end,
        allDay,
        who: event.who,
      };
      if (event.rrule === undefined) return item;
      const rule: Recurrence<Temporal.ZonedDateTime> = {
        ...parseRecurrenceRule(adapter, event.rrule),
        exclude: (event.exclude ?? []).map((date) => adapter.parseISO(date)),
      };
      // a time kept within the hours starts later: its cancelled starts and its end move with it
      const shownRule = allDay || readOnly ? rule : moveRecurrence(adapter, rule, start, clampToHours(item).start);
      return { ...item, rule, shownRule };
    }),
    ...data.proposals.map((proposal): Item => ({
      id: proposal.id,
      kind: "candidate",
      title: t.proposed,
      start: adapter.parseISO(proposal.start),
      end: adapter.parseISO(proposal.end),
      allDay: pickDays,
    })),
  ];
  let selectedId: string | undefined = data.proposals[0]?.id;
  let created = 0;
  let sent = false;

  const header = element("header", "wwa-header");
  if (data.title) header.append(element("h1", "wwa-title", data.title));
  const hint = element("p", "wwa-hint");
  /** The month and year views open a day; the day and week views pick a time. */
  const showHint = (view: CalendarView) => {
    const text = pickDays ? t.daysHint : view === "month" || view === "year" ? t.monthHint : t.hint;
    hint.textContent = readOnly ? data.timeZone : `${text} ${data.timeZone}`;
  };
  showHint(data.view);
  header.append(hint);

  const stage = element("div", readOnly ? "wwa-calendar wwa-calendar--shown" : "wwa-calendar");
  const footer = element("footer", "wwa-footer");
  const choice = element("p", "wwa-choice");
  const confirm = element("button", "wwa-confirm", t.confirm);
  confirm.type = "button";
  footer.append(choice, confirm);
  root.append(header, stage);
  if (!readOnly) root.append(footer);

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
  const daysFormat = new Intl.NumberFormat(data.locale, { style: "unit", unit: "day", unitDisplay: "long" });
  /** Whole days of an item, from its start to the midnight that ends it. */
  const countDays = (item: Item) =>
    Math.max(1, Math.round(adapter.getDifferenceInMinutes(item.end, item.start) / (24 * 60)));
  const capitalize = (text: string) => `${text.charAt(0).toLocaleUpperCase(data.locale)}${text.slice(1)}`;
  /** "Thu 24 December", or "Thu 24 December – Fri 25 December": the last day, not the midnight after it. */
  const formatDays = (item: Item) => {
    const first = dayFormat.format(adapter.toMillis(item.start));
    const last = dayFormat.format(adapter.toMillis(adapter.addDays(adapter.getStartOfDay(item.end), -1)));
    return capitalize(first === last ? first : `${first} – ${last}`);
  };
  /** "Fri 11 December · 09:30–11:45"; a time over midnight names both days. */
  const formatChoice = (item: Item) => {
    if (pickDays) return formatDays(item);
    if (!adapter.isSameDay(item.start, adapter.addMinutes(item.end, -1))) {
      return formatTimelineRange(adapter, item.start, item.end);
    }
    const day = dayFormat.format(adapter.toMillis(item.start));
    const range = `${adapter.format(item.start, "timeShort")}–${adapter.format(item.end, "timeShort")}`;
    return `${capitalize(day)} · ${range}`;
  };

  /** Busy time from `rangeStart` to `rangeEnd`: each occurrence of a recurring event there. */
  const busyIn = (rangeStart: Temporal.ZonedDateTime, rangeEnd: Temporal.ZonedDateTime): Busy[] =>
    items.flatMap((item): Busy[] => {
      if (item.kind !== "busy") return [];
      if (!item.rule) {
        const overlaps = adapter.isBefore(item.start, rangeEnd) && adapter.isBefore(rangeStart, item.end);
        return overlaps ? [{ item, start: item.start, end: item.end }] : [];
      }
      const duration = adapter.getDifferenceInMinutes(item.end, item.start);
      return getOccurrences(adapter, item.start, duration, item.rule, rangeStart, rangeEnd).map(({ start }) => ({
        item,
        start,
        end: adapter.addMinutes(start, duration),
      }));
    });
  /**
   * The times of an event as the calendar shows it: its own, or an occurrence's. The calendar
   * keeps it within the hours; the times are the real ones, on the occurrence's day.
   */
  const timesOf = (item: Item, occurrence: EventOccurrence<Temporal.ZonedDateTime> | undefined) => {
    if (!occurrence) return { start: item.start, end: item.end };
    const days = Math.round(
      adapter.getDifferenceInMinutes(adapter.getStartOfDay(occurrence.start), adapter.getStartOfDay(item.start)) /
        (24 * 60)
    );
    return { start: adapter.addDays(item.start, days), end: adapter.addDays(item.end, days) };
  };

  const selected = () => items.find((item) => item.id === selectedId);
  /** The busy events a proposed time overlaps, each once. */
  const conflicts = (candidate: Item) => [...new Set(busyIn(candidate.start, candidate.end).map(({ item }) => item))];

  /** "Planning", or "Planning (Anna, Ben)" where several people are shown. */
  const titleOf = (item: Item) => (item.who ? `${item.title} (${item.who.join(", ")})` : item.title);

  const refresh = () => {
    calendar?.update({ items });
    const current = selected();
    if (!current) {
      choice.textContent = pickDays ? t.pickDays : t.pickTime;
      confirm.disabled = true;
      return;
    }
    const overlap = conflicts(current);
    choice.replaceChildren(
      element("span", "wwa-choice-time", formatChoice(current)),
      element(
        "span",
        "wwa-choice-duration",
        ` · ${
          pickDays
            ? daysFormat.format(countDays(current))
            : formatDuration(adapter.getDifferenceInMinutes(current.end, current.start))
        }`
      )
    );
    if (overlap.length > 0) {
      choice.append(element("span", "wwa-warning", ` · ${t.overlaps(overlap.map(titleOf).join(", "))}`));
    }
    confirm.disabled = sent;
  };

  /** The times proposed in a day, or the proposed days that take it. */
  const dayProposals = (date: Temporal.ZonedDateTime) =>
    items.filter((item) =>
      item.kind !== "candidate"
        ? false
        : pickDays
          ? !adapter.isAfter(adapter.getStartOfDay(item.start), date) && adapter.isBefore(date, item.end)
          : adapter.isSameDay(item.start, date)
    );

  /**
   * A month day, in place of its events: how many times are proposed in it, the chosen one, and
   * when the user is busy. Too small to move times in: a click opens the day.
   */
  const renderMonthDay = (date: Temporal.ZonedDateTime) => {
    const proposals = dayProposals(date);
    // occurrences too: the month gets the items of a day, not when each of them takes it
    const busy = busyIn(date, adapter.addDays(date, 1));
    const dayFrom = adapter.setHours(date, from);
    const dayTo = to === 24 ? adapter.addDays(date, 1) : adapter.setHours(date, to);
    // busy over all the hours shown, or whole days: the day has no time to offer
    const isEveryones = ({ item }: Busy) => people.every((name) => item.who?.includes(name) ?? true);
    const busyAllDay = busy.some(
      (time) =>
        isEveryones(time) &&
        (time.item.allDay || (!adapter.isAfter(time.start, dayFrom) && !adapter.isBefore(time.end, dayTo)))
    );
    const chosen = proposals.find((item) => item.id === selectedId);
    if (proposals.length === 0 && busy.length === 0) return null;

    const content = element("span", "wwa-day");
    if (proposals.length > 0) content.append(element("span", "wwa-day-count", t.proposals(proposals.length)));
    if (chosen)
      content.append(element("span", "wwa-day-chosen", t.chosenAt(adapter.format(chosen.start, "timeShort"))));
    if (busyAllDay) content.append(element("span", "wwa-day-busy", t.busyAllDay));
    else if (people.length > 1 && busy.length > 0) {
      // the hours of one say little of the others': who is busy that day
      const names = people.filter((name) => busy.some(({ item }) => item.who?.includes(name) ?? true));
      content.append(element("span", "wwa-day-busy", t.busyPeople(names.join(", "))));
    } else if (busy.length > 0) {
      const first = busy.reduce((earliest, time) => (adapter.isBefore(time.start, earliest.start) ? time : earliest));
      const range = `${adapter.format(first.start, "timeShort")}–${adapter.format(first.end, "timeShort")}`;
      const more = busy.length > 1 ? ` +${busy.length - 1}` : "";
      content.append(element("span", "wwa-day-busy", `${t.busyAt(range)}${more}`));
    }
    return content;
  };

  /** A year day: a dot where times are proposed, a strong one where the chosen time is. */
  const renderYearDay = (date: Temporal.ZonedDateTime) => {
    const proposals = dayProposals(date);
    if (proposals.length === 0) return null;
    const chosen = proposals.some((item) => item.id === selectedId);
    return element("span", chosen ? "ww-year__dot ww-year__dot--strong" : "ww-year__dot");
  };
  /**
   * Scrolls the year to the month of the chosen time, else of the day shown first: it opens on
   * January, and in a chat frame December is far below.
   */
  const scrollYearToChoice = () => {
    const target = adapter.getStartOfDay(selected()?.start ?? adapter.parseISO(data.date));
    const day = stage.querySelector<HTMLElement>(`[data-ww-day="${adapter.toMillis(target)}"]`);
    const month = day?.closest<HTMLElement>(".ww-year__month");
    let scroller = month?.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!month || !scroller) return;
    scroller.scrollTop += month.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  };
  /** Scrolls the whole day of a calendar to look at down to the hours asked for: it begins at midnight. */
  const scrollToHours = () => {
    const scroller = stage.querySelector<HTMLElement>("[data-ww-scroll]");
    const day = stage.querySelector<HTMLElement>(".ww-dayweek__drawer");
    if (scroller && day) scroller.scrollTop = (day.offsetHeight / 24) * from;
  };
  const onChangeView = (view: CalendarView) => {
    showHint(view);
    if (readOnly && (view === "day" || view === "week")) requestAnimationFrame(scrollToHours);
    // after the year is drawn
    if (view === "year") requestAnimationFrame(scrollYearToChoice);
  };

  /** A clicked month or year day opens in the view the times are picked in. */
  const openDay = (date: Temporal.ZonedDateTime) => {
    calendar?.update({ view: data.view, viewValue: date });
    showHint(data.view);
  };

  /** The colors of an event: the user's busy time, a time proposed or the one chosen. */
  const kindOf = (item: Item) =>
    item.kind === "event"
      ? "wwa-event-shown"
      : item.kind === "busy"
        ? "wwa-busy"
        : item.id === selectedId
          ? "wwa-candidate wwa-selected"
          : "wwa-candidate";

  // only the hours the agent chose: the rest of the day is not what the user picks from
  const timeOptions = { timeStep: data.timeStep, hideMinMaxTime: true };
  const weekOptions = { ...timeOptions, days: data.days };
  const dayOptions = { ...timeOptions, resources: people.length > 0 };
  calendar = createCalendarBase<Item, Temporal.ZonedDateTime>(stage, {
    adapter,
    items,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) =>
      item.kind === "busy" && !item.allDay ? clampToHours(item) : { start: item.start, end: item.end },
    // busy whole days go to the row above the hours: the hours stay clear to pick a time in
    eventAllDayResolver: (item) => item.allDay,
    // a column for each in the day view; a time picked is a time of all of them
    resources: people.map((name) => ({ id: name, title: name })),
    eventResourceResolver: (item) => item.who ?? people,
    hiddenDays: data.hiddenDays as WeekDay[] | undefined,
    // a recurring busy event is in every week the user opens
    eventRecurrenceResolver: (item) => item.shownRule,
    renderEvent: (item, view, part) => {
      const card = element("div", `ww-event-card ${kindOf(item)}`);
      // the day view has the name above the column
      const title = view === "day" ? item.title : titleOf(item);
      // the agenda has the time beside the event, and the month no room for it
      if (part.allDay || view === "agenda" || view === "month") {
        card.append(element("span", "wwa-event-detail", title));
        return card;
      }
      const { start, end } = timesOf(item, part.occurrence);
      // as many lines as the event has room for: whole lines, never half a time
      const minutes = adapter.getDifferenceInMinutes(end, start);
      const lines = minutes < 60 ? " wwa-event--one-line" : minutes < 120 ? " wwa-event--two-lines" : "";
      const content = element("span", `wwa-event${lines}`);
      // to look at: what it is first, where a time to pick has its time first
      if (item.kind === "event") content.append(element("span", "wwa-event-title", title));
      if (isWholeDays(adapter, start, end)) content.append(element("span", "wwa-event-time", t.allDay));
      else {
        // start and end on one line; a narrow day puts the end under the start
        const range = element("span", "wwa-event-range");
        range.append(
          element("span", "", adapter.format(start, "timeShort")),
          element("span", "", `–${adapter.format(end, "timeShort")}`)
        );
        content.append(range);
      }
      // below the time: what the busy time is, or how long a proposed time lasts
      if (item.kind === "busy") content.append(element("span", "wwa-event-detail", title));
      else if (item.kind === "candidate" && minutes >= 90 && !isWholeDays(adapter, start, end))
        content.append(element("span", "wwa-event-detail", formatDuration(minutes)));
      card.append(content);
      return card;
    },
    view: data.view,
    viewValue: adapter.parseISO(data.date),
    // nothing to pick: no time is off the calendar, nor hatched as past
    timeFrame: readOnly ? undefined : { hourMin: data.hours.from, hourMax: data.hours.to },
    disabled: readOnly,
    // times are picked in a day or a week; the month and the year show where they are
    views: readOnly
      ? {
          day: dayView({ resources: people.length > 0 }),
          week: weekView({ days: data.days }),
          month: monthView(),
          year: yearView(),
          agenda: agendaView({ period: "week" }),
        }
      : {
          day: dayView(dayOptions),
          week: weekView(weekOptions),
          // days are picked in the month too, as bars; times only in a day or a week
          month: pickDays
            ? monthView({ timeStep: data.timeStep })
            : monthView({ renderDay: renderMonthDay, onDayClick: openDay }),
          year: yearView({ renderDay: renderYearDay, onDayClick: openDay }),
        },
    onChangeView,
    // days off: no time to draw or drop there
    getIsDayDisabled: (date) => !readOnly && !data.workingDays.includes(adapter.getWeekDay(date)),
    scrollable: true,
    onEventChange: (item, start, end, { allDay }) => {
      // busy time is the user's real calendar: it stays where it is; a time picked is a time,
      // not whole days in the row above the hours
      if (item.kind === "candidate" && allDay === pickDays && !sent) {
        items = items.map((other) => (other.id === item.id ? { ...other, start, end } : other));
        selectedId = item.id;
      }
      refresh();
    },
    onEventCreate: (start, end, { allDay }) => {
      if (sent) return;
      const inMonth = calendar?.view === "month" || calendar?.view === "year";
      let range = { start, end };
      if (pickDays) {
        // days are drawn in the row above the hours, or a month day is double-clicked: that day
        if (inMonth) {
          const day = adapter.getStartOfDay(start);
          range = { start: day, end: adapter.addDays(day, 1) };
        } else if (!allDay) return;
      } else if (allDay || inMonth) {
        // a month day, or days drawn in the row above the hours, are whole days, not a time to
        // pick: a click on a month day opens the day instead
        return;
      }
      created += 1;
      const id = `own-${created}`;
      items = [
        ...items,
        { id, kind: "candidate", title: pickDays ? t.ownDays : t.ownTime, ...range, allDay: pickDays },
      ];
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
    const message = pickDays
      ? formatDaysChoiceMessage(
          t.choice(formatDays(current)),
          {
            start: adapter.toISO(current.start).slice(0, 10),
            end: adapter.toISO(current.end).slice(0, 10),
            days: countDays(current),
          },
          data.timeZone
        )
      : formatChoiceMessage(
          t.choice(formatTimelineRange(adapter, current.start, current.end)),
          { start: adapter.toISO(current.start), end: adapter.toISO(current.end) },
          data.timeZone
        );
    void app.sendMessage({ role: "user", content: [{ type: "text", text: message }] });
  });

  refresh();
  if (readOnly) requestAnimationFrame(scrollToHours);
}

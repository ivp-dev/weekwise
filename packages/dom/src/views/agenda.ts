import {
  AGENDA_START_ATTRIBUTE,
  EVENT_SLOT_ATTRIBUTE,
  formatAgendaTime,
  getAgendaDays,
  getAgendaNotes,
  getAgendaNow,
  getAgendaSlot,
  getDayTarget,
  type AgendaDay as CoreAgendaDay,
  type AgendaEvent as CoreAgendaEvent,
  type AgendaViewOptions,
  type CalendarDate,
} from "@weekwise/core";

import { h } from "../dom";
import { bindEventShortcuts, onMidnight, onMinute, type ViewContext } from "./context";

type AgendaDay = CoreAgendaDay<unknown, CalendarDate>;
type AgendaEvent = CoreAgendaEvent<unknown, CalendarDate>;

/**
 * The events of a month or a week as a list, day by day: the date, then the time and the card of
 * each event. An event of several days is in each of them. A date opens in the day view, else the week.
 */
export function renderAgendaView(ctx: ViewContext, options: AgendaViewOptions): HTMLElement {
  const { dateUtils, messages } = ctx;
  const days = getAgendaDays(dateUtils, ctx.eventMap, ctx.viewValue, ctx.startWeek, ctx.shownDays, options);
  const dayTarget = getDayTarget(ctx.views, "agenda");

  const heading = ({ date, isToday }: AgendaDay) => {
    const content = [
      h("span", { class: "ww-agenda__day-number" }, dateUtils.getMonthDay(date)),
      h(
        "span",
        { class: "ww-agenda__weekday" },
        isToday ? messages.today : dateUtils.weekDayShortName(dateUtils.getWeekDay(date))
      ),
    ];
    const label = dateUtils.format(date, "dateLong");
    return h(
      "h3",
      { class: "ww-agenda__date", "aria-current": isToday ? "date" : null },
      dayTarget
        ? h(
            "button",
            {
              type: "button",
              class: "ww-agenda__date-button",
              "aria-label": label,
              onclick: () => ctx.openView(dayTarget, date),
            },
            content
          )
        : h("span", { class: "ww-agenda__date-button" }, content)
    );
  };

  const eventRow = (event: AgendaEvent, day: AgendaDay, order: number) => {
    const { isStart, isEnd, allDay } = event;
    const notes = getAgendaNotes(event, messages);
    return h(
      "li",
      { class: "ww-agenda__item" },
      h(
        "div",
        {
          class: "ww-agenda__event",
          role: "button",
          tabindex: 0,
          "data-key": String(event.key),
          [EVENT_SLOT_ATTRIBUTE]: getAgendaSlot(day.index, order),
          "data-all-day": allDay,
        },
        h("span", { class: "ww-agenda__time" }, formatAgendaTime(dateUtils, event, messages)),
        h(
          "div",
          { class: "ww-agenda__content" },
          ctx.renderEventContent(event, { isStart, isEnd, allDay }),
          notes.length > 0 && h("span", { class: "ww-agenda__note" }, notes.join(", "))
        )
      )
    );
  };

  const dayRow = (day: AgendaDay) => {
    const list =
      day.events.length > 0
        ? h(
            "ul",
            { class: "ww-agenda__events" },
            day.events.map((event, idx) => eventRow(event, day, idx))
          )
        : h("p", { class: "ww-agenda__empty" }, messages.noEvents);
    if (day.isToday) showNow(ctx, list, day.events);
    return h(
      "section",
      {
        class: "ww-agenda__day",
        "data-today": day.isToday,
        "data-past": day.isPast,
        [AGENDA_START_ATTRIBUTE]: day.isStart,
      },
      heading(day),
      list
    );
  };

  const root = h(
    "div",
    { class: "ww-agenda", "data-ww-scroll": "agenda" },
    days.length > 0
      ? days.map(dayRow)
      : h("p", { class: "ww-agenda__empty ww-agenda__empty--period" }, messages.noEvents)
  );
  bindEventShortcuts(root, ".ww-agenda__event", ctx);
  onMidnight(ctx, ctx.refresh);
  return root;
}

/** Draws the line of the current time over today's events, and moves it down as time goes. */
function showNow(ctx: ViewContext, list: HTMLElement, events: AgendaEvent[]) {
  const { dateUtils } = ctx;
  const rows = list.querySelectorAll(".ww-agenda__event");
  const time = h("span", { class: "ww-agenda__now-time" });
  const line = h("span", { class: "ww-agenda__now", "aria-hidden": "true" }, time);
  const update = () => {
    const now = getAgendaNow(dateUtils, events);
    if (!now) return;
    time.textContent = dateUtils.format(dateUtils.getNow(), "timeShort");
    line.style.top = `${now.progress * 100}%`;
    const row = rows[now.index];
    // under the text of the event
    if (line.parentNode !== row) row.prepend(line);
  };
  update();
  onMinute(ctx, update);
}

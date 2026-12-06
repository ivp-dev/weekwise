import {
  formatMonthName,
  getDayKey,
  getMonthGrid,
  getWeekdayNames,
  getYearDayTarget,
  getYearFocusDay,
  getYearMonths,
  groupEventsByDay,
  YEAR_VIEW_KEY_STEPS,
  type CalendarDate,
} from "@weekwise/core";

import { h } from "../dom";
import type { ViewContext } from "./context";

/** Events in a day from which its dot is strong. */
const MANY_EVENTS = 3;

/**
 * The twelve months of a year, each a small grid of days: a dot marks a day with events. A day
 * opens in the day view (else week, else month), a month's name in the month view. One day is in
 * the tab order; the arrow keys move between days.
 */
export function renderYearView(ctx: ViewContext): HTMLElement {
  const { dateUtils } = ctx;
  const dayEvents = groupEventsByDay(ctx.eventMap, dateUtils);
  const weekdayNames = getWeekdayNames(dateUtils, ctx.startWeek);
  const dayTarget = getYearDayTarget(ctx.views);
  const canOpenDay = Boolean(ctx.yearDayClick || dayTarget);
  const focusDay = dateUtils.toMillis(getYearFocusDay(dateUtils, ctx.viewValue));
  // each day by its start in milliseconds, for clicks and the arrow keys
  const days = new Map<number, CalendarDate>();

  const mark = (date: CalendarDate) => {
    const events = dayEvents.get(getDayKey(dateUtils, date)) ?? [];
    if (ctx.renderYearDay) return ctx.renderYearDay(date, events);
    if (events.length === 0) return null;
    return h("span", { class: events.length >= MANY_EVENTS ? "ww-year__dot ww-year__dot--strong" : "ww-year__dot" });
  };

  const month = (start: CalendarDate) => {
    const name = formatMonthName(dateUtils, start);
    const cells = getMonthGrid(dateUtils, start, ctx.startWeek).map((date) => {
      if (!dateUtils.isSameMonth(date, start)) return h("span", { "aria-hidden": "true" });
      const millis = dateUtils.toMillis(date);
      days.set(millis, date);
      const today = dateUtils.isToday(date);
      return h(
        "button",
        {
          type: "button",
          class: "ww-year__day",
          "data-ww-day": millis,
          "data-today": today,
          "aria-current": today ? "date" : null,
          "aria-label": dateUtils.format(date, "dateLong"),
          tabindex: millis === focusDay ? 0 : -1,
          disabled: !canOpenDay,
        },
        h("span", { class: "ww-year__day-number" }, dateUtils.getMonthDay(date)),
        h("span", { class: "ww-year__day-mark" }, mark(date))
      );
    });
    return h(
      "section",
      { class: "ww-year__month", "aria-label": name },
      h(
        "h3",
        { class: "ww-year__month-title" },
        ctx.views.includes("month")
          ? h(
              "button",
              { type: "button", class: "ww-year__month-button", onclick: () => ctx.openView("month", start) },
              name
            )
          : name
      ),
      h(
        "div",
        { class: "ww-year__grid" },
        weekdayNames.map((weekdayName) => h("span", { class: "ww-year__weekday", "aria-hidden": "true" }, weekdayName)),
        cells
      )
    );
  };

  const root = h(
    "div",
    { class: "ww-year" },
    h("div", { class: "ww-year__months" }, getYearMonths(dateUtils, ctx.viewValue).map(month))
  );

  const dayOf = (target: EventTarget | null) => {
    const button = (target as Element | null)?.closest<HTMLElement>("[data-ww-day]");
    return button ? days.get(Number(button.dataset.wwDay)) : undefined;
  };

  /** Moves the day in the tab order to `millis`, and the focus with it. */
  const focus = (millis: number) => {
    const button = root.querySelector<HTMLElement>(`[data-ww-day="${millis}"]`);
    if (!button) return;
    for (const tabbable of root.querySelectorAll('[data-ww-day][tabindex="0"]'))
      tabbable.setAttribute("tabindex", "-1");
    button.setAttribute("tabindex", "0");
    button.focus();
  };

  root.addEventListener("click", (e) => {
    const date = dayOf(e.target);
    if (date === undefined) return;
    if (ctx.yearDayClick) ctx.yearDayClick(date);
    else if (dayTarget) ctx.openView(dayTarget, date);
  });

  root.addEventListener("keydown", (e) => {
    const step = YEAR_VIEW_KEY_STEPS[e.key];
    const date = dayOf(e.target);
    if (step === undefined || date === undefined) return;
    e.preventDefault();
    // the days of the year shown only: the toolbar goes to another year
    focus(dateUtils.toMillis(dateUtils.getStartOfDay(dateUtils.addDays(date, step))));
  });

  root.addEventListener("focusin", (e) => {
    const button = (e.target as Element).closest<HTMLElement>("[data-ww-day]");
    if (button && button.getAttribute("tabindex") !== "0") focus(Number(button.dataset.wwDay));
  });

  return root;
}

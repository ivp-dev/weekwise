import { formatMonthYear, getMonthGrid, getViewHeading, isInViewPeriod, type CalendarView } from "@weekwise/core";

import { chevron, h, inheritTheme } from "../dom";
import type { ViewContext } from "./context";

const VIEWS: CalendarView[] = ["day", "week", "month"];

/** Navigation buttons, date picker and view switcher. */
export function renderToolbar(ctx: ViewContext): HTMLElement {
  const navButton = (direction: "backward" | "forward") =>
    h(
      "button",
      {
        type: "button",
        class: "ww-nav-btn",
        "aria-label": direction === "forward" ? ctx.messages.next : ctx.messages.previous,
        onclick: () => (direction === "forward" ? ctx.next() : ctx.prev()),
      },
      chevron(`ww-icon ww-icon--${direction}`)
    );

  return h(
    "div",
    { class: "ww-toolbar" },
    renderDateNavigator(ctx),
    h(
      "div",
      { class: "ww-toolbar__nav", role: "group" },
      navButton("backward"),
      h("button", { type: "button", class: "ww-toolbar__today", onclick: () => ctx.today() }, ctx.messages.today),
      navButton("forward")
    ),
    h(
      "div",
      { class: "ww-toolbar__views", role: "tablist" },
      VIEWS.map((view) =>
        h(
          "button",
          {
            type: "button",
            role: "tab",
            class: view === ctx.view ? "ww-toolbar__view ww-toolbar__view--active" : "ww-toolbar__view",
            "aria-selected": String(view === ctx.view),
            onclick: () => ctx.setView(view),
          },
          ctx.messages[view]
        )
      )
    )
  );
}

/** Heading button that opens a month picker popover. */
function renderDateNavigator(ctx: ViewContext): HTMLElement {
  const { dateUtils } = ctx;
  let popover: HTMLElement | null = null;
  let pickerMonth = dateUtils.getStartOfMonth(ctx.viewValue);

  const toggle = h(
    "button",
    {
      type: "button",
      class: "ww-navigator__toggle",
      "aria-label": ctx.messages.chooseDate,
      "aria-expanded": "false",
      "aria-haspopup": "dialog",
      onclick: () => (popover ? close() : open()),
      onkeydown: (e: Event) => (e as KeyboardEvent).key === "Escape" && close(),
    },
    getViewHeading(dateUtils, ctx.view, ctx.viewValue, ctx.startWeek),
    chevron("ww-icon ww-navigator__icon")
  );

  const handleOutside = (e: PointerEvent) => {
    const target = e.target as Node;
    if (!toggle.contains(target) && !popover?.contains(target)) close();
  };
  const handleKey = (e: KeyboardEvent) => e.key === "Escape" && close();

  const renderPicker = () => {
    if (!popover) return;
    const days = getMonthGrid(dateUtils, pickerMonth, ctx.startWeek);
    popover.replaceChildren(
      h(
        "div",
        { class: "ww-popover__header" },
        h(
          "button",
          {
            type: "button",
            "aria-label": ctx.messages.previousMonth,
            onclick: () => {
              pickerMonth = dateUtils.addMonths(pickerMonth, -1);
              renderPicker();
            },
          },
          chevron("ww-icon ww-icon--backward")
        ),
        h(
          "div",
          { class: "ww-popover__title" },
          formatMonthYear(dateUtils, pickerMonth)
        ),
        h(
          "button",
          {
            type: "button",
            "aria-label": ctx.messages.nextMonth,
            onclick: () => {
              pickerMonth = dateUtils.addMonths(pickerMonth, 1);
              renderPicker();
            },
          },
          chevron("ww-icon ww-icon--forward")
        )
      ),
      h(
        "div",
        { class: "ww-popover__grid" },
        days.slice(0, 7).map((day) =>
          h("div", { class: "ww-popover__weekday" }, dateUtils.weekDayShortName(dateUtils.getWeekDay(day)))
        ),
        days.map((day, index) => {
          const classes = ["ww-popover__day"];
          if (dateUtils.getMonths(day) !== dateUtils.getMonths(pickerMonth)) classes.push("ww-popover__day--outside");
          if (dateUtils.isToday(day)) classes.push("ww-popover__day--today");
          // The open period as a band: a day in day view, a row in week view. Month view needs none.
          if (ctx.view !== "month" && isInViewPeriod(dateUtils, ctx.view, ctx.viewValue, day)) {
            classes.push("ww-popover__day--selected");
            if (ctx.view === "day" || index % 7 === 0) classes.push("ww-popover__day--range-start");
            if (ctx.view === "day" || index % 7 === 6) classes.push("ww-popover__day--range-end");
          }
          return h(
            "button",
            {
              type: "button",
              class: classes.join(" "),
              onclick: () => {
                close();
                ctx.setViewValue(day);
              },
            },
            dateUtils.getMonthDay(day)
          );
        })
      )
    );
  };

  const position = () => {
    if (!popover) return;
    const anchor = toggle.getBoundingClientRect();
    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    const spaceBelow = window.innerHeight - anchor.bottom;
    const top = spaceBelow < height + 8 && anchor.top > height + 8 ? anchor.top - height - 6 : anchor.bottom + 6;
    const left = Math.min(
      Math.max(anchor.left + anchor.width / 2 - width / 2, 8),
      Math.max(window.innerWidth - width - 8, 8)
    );
    popover.style.top = `${top + window.scrollY}px`;
    popover.style.left = `${left + window.scrollX}px`;
  };

  function open() {
    pickerMonth = dateUtils.getStartOfMonth(ctx.viewValue);
    popover = h("div", { class: "ww-popover", role: "dialog", "aria-label": ctx.messages.chooseDate });
    inheritTheme(toggle, popover);
    document.body.append(popover);
    renderPicker();
    position();
    toggle.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", position);
  }

  function close() {
    if (!popover) return;
    popover.remove();
    popover = null;
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", handleOutside);
    document.removeEventListener("keydown", handleKey);
    window.removeEventListener("resize", position);
  }

  ctx.onCleanup(close);

  return h("div", { class: "ww-navigator" }, toggle);
}

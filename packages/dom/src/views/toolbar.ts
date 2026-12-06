import { formatMonthYear, getMonthGrid, getViewHeading, isInViewPeriod, type CalendarView } from "@weekwise/core";

import { chevron, h, inheritTheme, placePopover } from "../dom";
import type { ViewContext } from "./context";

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
    // a single view needs no switch
    ctx.views.length > 1 &&
      h(
        "div",
        { class: "ww-toolbar__views", role: "tablist" },
        ctx.views.map((view) =>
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
      ),
    // in place of the tabs in a narrow calendar
    ctx.views.length > 1 && h("div", { class: "ww-toolbar__view-select" }, renderViewSelect(ctx))
  );
}

/** The view as one button with a list: the view tabs of a calendar too narrow for them. */
function renderViewSelect(ctx: ViewContext): HTMLElement {
  let list: HTMLElement | null = null;
  let active = ctx.view;
  const listId = `ww-views-${(nextId += 1)}`;

  const toggle = h(
    "button",
    {
      type: "button",
      class: "ww-view-select",
      "aria-haspopup": "listbox",
      "aria-expanded": "false",
      "aria-label": `${ctx.messages.chooseView}: ${ctx.messages[ctx.view]}`,
      onclick: () => (list ? close(false) : open()),
      onkeydown: (e: Event) => {
        const { key } = e as KeyboardEvent;
        if (key === "ArrowDown" || key === "ArrowUp") {
          e.preventDefault();
          open();
        }
      },
    },
    ctx.messages[ctx.view],
    chevron("ww-icon ww-view-select__icon")
  );

  const views = ctx.views;
  const options = views.map((view) =>
    h(
      "div",
      {
        id: `${listId}-${view}`,
        role: "option",
        tabindex: -1,
        class: "ww-view-list__option",
        "aria-selected": String(view === ctx.view),
        onclick: () => select(view),
        onpointermove: () => focus(view),
      },
      ctx.messages[view],
      view === ctx.view && check()
    )
  );

  const focus = (view: CalendarView) => {
    active = view;
    options.forEach((option, idx) => {
      const isActive = views[idx] === view;
      option.classList.toggle("ww-view-list__option--active", isActive);
      if (isActive) option.focus();
    });
  };

  const handleListKey = (event: Event) => {
    const e = event as KeyboardEvent;
    const index = views.indexOf(active);
    const moveTo = (next: number) => {
      e.preventDefault();
      focus(views[(next + views.length) % views.length] ?? active);
    };
    switch (e.key) {
      case "ArrowDown":
        return moveTo(index + 1);
      case "ArrowUp":
        return moveTo(index - 1);
      case "Home":
        return moveTo(0);
      case "End":
        return moveTo(views.length - 1);
      case "Enter":
      case " ":
        e.preventDefault();
        return select(active);
      case "Escape":
        e.preventDefault();
        return close(true);
      case "Tab":
        return close(false);
    }
  };

  const handleOutside = (e: PointerEvent) => {
    const target = e.target as Node;
    if (!toggle.contains(target) && !list?.contains(target)) close(false);
  };

  const position = () => {
    if (list) placePopover(toggle, list, "end");
  };

  function open() {
    if (list) return;
    list = h(
      "div",
      {
        id: listId,
        class: "ww-view-list",
        role: "listbox",
        "aria-label": ctx.messages.chooseView,
        onkeydown: handleListKey,
      },
      options
    );
    inheritTheme(toggle, list);
    document.body.append(list);
    position();
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-controls", listId);
    focus(ctx.view);
    document.addEventListener("pointerdown", handleOutside);
    window.addEventListener("resize", position);
  }

  function close(returnFocus: boolean) {
    if (!list) return;
    list.remove();
    list = null;
    toggle.setAttribute("aria-expanded", "false");
    toggle.removeAttribute("aria-controls");
    document.removeEventListener("pointerdown", handleOutside);
    window.removeEventListener("resize", position);
    if (returnFocus) toggle.focus();
  }

  function select(view: CalendarView) {
    close(true);
    ctx.setView(view);
  }

  ctx.onCleanup(() => close(false));
  return toggle;
}

let nextId = 0;

/** Mark of the open view in the view list. */
function check(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "ww-view-list__check");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M3 8.5 6.5 12 13 4.5");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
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
    h("span", { class: "ww-navigator__label" }, getViewHeading(dateUtils, ctx.view, ctx.viewValue, ctx.startWeek)),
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
        h("div", { class: "ww-popover__title" }, formatMonthYear(dateUtils, pickerMonth)),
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
        days
          .slice(0, 7)
          .map((day) =>
            h("div", { class: "ww-popover__weekday" }, dateUtils.weekDayShortName(dateUtils.getWeekDay(day)))
          ),
        days.map((day, index) => {
          const classes = ["ww-popover__day"];
          if (dateUtils.getMonths(day) !== dateUtils.getMonths(pickerMonth)) classes.push("ww-popover__day--outside");
          if (dateUtils.isToday(day)) classes.push("ww-popover__day--today");
          // The open period as a band: a day in day view, a row in week view. Month and year views need none.
          if ((ctx.view === "day" || ctx.view === "week") && isInViewPeriod(dateUtils, ctx.view, ctx.viewValue, day)) {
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
    if (popover) placePopover(toggle, popover);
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

import {
  getDatePickerLabels,
  getDatePickerModel,
  getViewHeading,
  moveDatePickerFocus,
  openDatePicker,
  pickDatePicker,
  shiftDatePicker,
  zoomInDatePicker,
  zoomOutDatePicker,
  type CalendarDate,
  type CalendarView,
  type DatePickerCell,
  type DatePickerContext,
  type DatePickerState,
} from "@weekwise/core";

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
    // capture: a press that the timeline or an event stops still closes it
    document.addEventListener("pointerdown", handleOutside, true);
    window.addEventListener("resize", position);
  }

  function close(returnFocus: boolean) {
    if (!list) return;
    list.remove();
    list = null;
    toggle.setAttribute("aria-expanded", "false");
    toggle.removeAttribute("aria-controls");
    document.removeEventListener("pointerdown", handleOutside, true);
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

/**
 * Heading button that opens the date picker: days in the day and week views, months in the
 * month view, years in the year view. The picker's rules are in `@weekwise/core`.
 */
function renderDateNavigator(ctx: ViewContext): HTMLElement {
  const { dateUtils, messages } = ctx;
  const pickerCtx: DatePickerContext<CalendarDate> = {
    dateUtils,
    view: ctx.view,
    viewValue: ctx.viewValue,
    selectedDate: ctx.selectedDate,
    startWeek: ctx.startWeek,
  };
  let popover: HTMLElement | null = null;
  let state = openDatePicker(pickerCtx);

  const toggle = h(
    "button",
    {
      type: "button",
      class: "ww-navigator__toggle",
      "aria-label": messages.chooseDate,
      "aria-expanded": "false",
      "aria-haspopup": "dialog",
      onclick: () => (popover ? close(false) : open()),
      onkeydown: (e: Event) => {
        const { key } = e as KeyboardEvent;
        if (key === "Escape") close(false);
        // into the grid, as from a combobox
        if (key === "ArrowDown" && !popover) {
          e.preventDefault();
          open(true);
        }
      },
    },
    h("span", { class: "ww-navigator__label" }, getViewHeading(dateUtils, ctx.view, ctx.viewValue, ctx.startWeek)),
    chevron("ww-icon ww-navigator__icon")
  );

  const handleOutside = (e: PointerEvent) => {
    const target = e.target as Node;
    if (!toggle.contains(target) && !popover?.contains(target)) close(false);
  };

  /** Shows `next`; with `focus`, the focused cell takes the focus (keyboard, or a cell replaced). */
  const show = (next: DatePickerState<CalendarDate>, focus: boolean) => {
    state = next;
    renderPicker();
    if (focus) body.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  };

  const pick = (date: CalendarDate) => {
    const result = pickDatePicker(pickerCtx, state, date);
    if (result.type === "zoom") return show(result.state, true);
    close(true);
    ctx.setViewValue(result.date);
  };

  const handleKey = (event: Event) => {
    const e = event as KeyboardEvent;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      const zoomed = zoomInDatePicker(pickerCtx, state);
      return zoomed ? show(zoomed, true) : close(true);
    }
    // only the grid moves its focus; the header buttons keep their keys
    if (!(e.target as Element).closest(".ww-popover__cell")) return;
    const moved = moveDatePickerFocus(pickerCtx, state, e.key, e.shiftKey);
    if (moved) {
      e.preventDefault();
      show(moved, true);
    }
  };

  const renderCell = (cell: DatePickerCell<CalendarDate>, kind: "day" | "unit") => {
    const classes = ["ww-popover__cell", `ww-popover__${kind}`];
    if (cell.isOutside) classes.push("ww-popover__cell--outside");
    if (cell.isToday) classes.push("ww-popover__cell--today");
    if (cell.isSelected) classes.push("ww-popover__cell--selected");
    if (cell.isRangeStart) classes.push("ww-popover__cell--range-start");
    if (cell.isRangeEnd) classes.push("ww-popover__cell--range-end");
    return h(
      "button",
      {
        type: "button",
        class: classes.join(" "),
        tabindex: cell.isFocused ? 0 : -1,
        "aria-label": cell.ariaLabel,
        "aria-pressed": String(cell.isSelected),
        "aria-current": cell.isToday ? "date" : null,
        onclick: () => pick(cell.date),
      },
      cell.label
    );
  };

  // The header is made once and updated in place: a header button keeps the focus as the picker pages
  const navButton = (direction: -1 | 1) =>
    h(
      "button",
      {
        type: "button",
        class: "ww-popover__nav",
        onclick: () => show(shiftDatePicker(pickerCtx, state, direction), false),
      },
      chevron(`ww-icon ww-icon--${direction < 0 ? "backward" : "forward"}`)
    );
  const prevButton = navButton(-1);
  const nextButton = navButton(1);
  const titleButton = h("button", {
    type: "button",
    class: "ww-popover__title",
    "aria-live": "polite",
    onclick: () => {
      const zoomed = zoomOutDatePicker(pickerCtx, state);
      if (zoomed) show(zoomed, false);
    },
  });
  const body = h("div", null);

  const setAttribute = (element: Element, name: string, value: string | null) => {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  };

  function renderPicker() {
    const model = getDatePickerModel(pickerCtx, state);
    const labels = getDatePickerLabels(messages, model.level);

    prevButton.setAttribute("aria-label", labels.previous);
    nextButton.setAttribute("aria-label", labels.next);
    // not `disabled`: a disabled button drops the focus it has
    setAttribute(titleButton, "aria-disabled", model.canZoomOut ? null : "true");
    setAttribute(titleButton, "aria-label", labels.zoomOut ? `${model.title}, ${labels.zoomOut}` : null);
    titleButton.replaceChildren(h("span", null, model.title));
    if (model.canZoomOut) titleButton.append(chevron("ww-icon ww-popover__title-icon"));

    body.replaceChildren(
      model.level === "days"
        ? h(
            "div",
            { class: model.isWeekPick ? "ww-popover__days ww-popover__days--week" : "ww-popover__days" },
            h(
              "div",
              { class: "ww-popover__weekdays", "aria-hidden": "true" },
              model.weekdays.map((name) => h("div", { class: "ww-popover__weekday" }, name))
            ),
            model.rows.map((row) =>
              h(
                "div",
                { class: "ww-popover__week" },
                row.map((cell) => renderCell(cell, "day"))
              )
            )
          )
        : h(
            "div",
            { class: "ww-popover__units" },
            model.rows.flat().map((cell) => renderCell(cell, "unit"))
          )
    );
  }

  const position = () => {
    if (popover) placePopover(toggle, popover);
  };

  function open(focus = false) {
    popover = h("div", {
      class: "ww-popover",
      role: "dialog",
      "aria-label": messages.chooseDate,
      onkeydown: handleKey,
    });
    inheritTheme(toggle, popover);
    document.body.append(popover);
    popover.append(h("div", { class: "ww-popover__header" }, prevButton, titleButton, nextButton), body);
    show(openDatePicker(pickerCtx), focus);
    position();
    toggle.setAttribute("aria-expanded", "true");
    // capture: a press that the timeline or an event stops still closes it
    document.addEventListener("pointerdown", handleOutside, true);
    window.addEventListener("resize", position);
  }

  function close(returnFocus: boolean) {
    if (!popover) return;
    popover.remove();
    popover = null;
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", handleOutside, true);
    window.removeEventListener("resize", position);
    if (returnFocus) toggle.focus({ preventScroll: true });
  }

  ctx.onCleanup(() => close(false));

  return h("div", { class: "ww-navigator" }, toggle);
}

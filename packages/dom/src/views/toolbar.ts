import { getViewHeading, type CalendarDate, type CalendarView, type DatePickerContext } from "@weekwise/core";

import { chevron, h, inheritTheme, placePopover } from "../dom";
import type { ViewContext } from "./context";
import { createDatePicker } from "./datePicker";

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
    renderSidebarToggle(ctx),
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

/** The button that slides the sidebar in, when it is not always shown. */
function renderSidebarToggle(ctx: ViewContext): HTMLElement | null {
  const { sidebar } = ctx;
  if (sidebar?.mode !== "offcanvas") return null;
  return h(
    "button",
    {
      type: "button",
      class: "ww-toolbar__sidebar",
      "aria-label": ctx.messages.sidebar,
      "aria-controls": sidebar.id,
      "aria-expanded": String(sidebar.open),
      onclick: () => sidebar.setOpen(!sidebar.open),
    },
    menuIcon()
  );
}

/** Three lines: the sidebar's button. */
function menuIcon(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "ww-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M2.5 4h11M2.5 8h11M2.5 12h11");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.6");
  path.setAttribute("stroke-linecap", "round");
  svg.append(path);
  return svg;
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

  const picker = createDatePicker({
    onCommit: (date) => {
      close(true);
      ctx.setViewValue(date);
    },
    onClose: () => close(true),
  });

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

  const position = () => {
    if (popover) placePopover(toggle, popover);
  };

  function open(focus = false) {
    popover = h("div", { class: "ww-popover", role: "dialog", "aria-label": messages.chooseDate }, picker.element);
    inheritTheme(toggle, popover);
    document.body.append(popover);
    picker.open(pickerCtx, messages, focus);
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

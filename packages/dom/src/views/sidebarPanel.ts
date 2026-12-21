import type { CalendarDate, DateAdapter } from "@weekwise/core";

import { h } from "../dom";
import type { SidebarContent, SidebarOptions } from "../types";
import type { ViewContext } from "./context";
import { createDatePicker } from "./datePicker";

/** What the calendar gives its sidebar. */
export interface SidebarHost {
  /** Id for the sidebar's element: the toolbar's button controls it. */
  id: string;
  /** Opens or closes a sidebar that slides in. */
  setOpen(open: boolean): void;
}

/** A sidebar in the calendar: made once, updated on every render of the calendar. */
export interface SidebarController {
  readonly element: HTMLElement;
  /** The shade over the calendar behind a sidebar that slides in; null for a static one. */
  readonly backdrop: HTMLElement | null;
  /** Follows the calendar: the month shows the period it shows, in its language. */
  update(ctx: ViewContext): void;
  /** Shows or hides a sidebar that slides in. */
  setOpen(open: boolean): void;
  destroy(): void;
}

/**
 * The sidebar: the user's header, a month to pick a date in, the user's content. Static, it stays
 * beside the calendar; `offcanvas`, it slides in over the calendar from the toolbar's button and
 * closes on Escape, on the shade and when a date is picked.
 */
export function mountSidebar(options: SidebarOptions, host: SidebarHost): SidebarController {
  const offcanvas = options.mode === "offcanvas";
  const close = () => host.setOpen(false);
  let ctx: ViewContext | null = null;
  // what the month was last opened on: it is opened again only when the calendar moves
  let shown: { key: string; dateUtils: DateAdapter<CalendarDate> } | null = null;

  const picker =
    options.datePicker === false
      ? null
      : createDatePicker({
          onCommit: (date) => {
            // the day itself, not its period's first: it stays selected in the other views
            ctx?.setViewValue(date);
            if (offcanvas) close();
          },
          onClose: () => {
            if (offcanvas) close();
          },
        });

  /** The user's content in a slot of its own, or nothing. */
  const slot = (className: string, render: SidebarOptions["renderHeader"]) => {
    const content: SidebarContent = render?.({ close });
    if (content === null || content === undefined || content === "") return null;
    return h("div", { class: className }, content);
  };

  const closeButton = offcanvas
    ? h("button", { type: "button", class: "ww-sidebar__close", onclick: close }, crossIcon())
    : null;

  const element = h(
    "aside",
    {
      id: host.id,
      class: offcanvas ? "ww-sidebar ww-sidebar--offcanvas" : "ww-sidebar",
      // takes the focus as it slides in
      tabindex: offcanvas ? -1 : null,
      onkeydown: (e: Event) => {
        if (offcanvas && (e as KeyboardEvent).key === "Escape") {
          e.preventDefault();
          close();
        }
      },
    },
    closeButton,
    slot("ww-sidebar__header", options.renderHeader),
    picker && h("div", { class: "ww-sidebar__picker" }, picker.element),
    slot("ww-sidebar__content", options.renderContent)
  );

  const backdrop = offcanvas ? h("div", { class: "ww-sidebar-backdrop", onclick: close }) : null;

  return {
    element,
    backdrop,
    update(next) {
      ctx = next;
      const { dateUtils, messages } = next;
      element.setAttribute("aria-label", messages.sidebar);
      closeButton?.setAttribute("aria-label", messages.closeSidebar);
      if (!picker) return;
      const key = [
        next.view,
        dateUtils.toMillis(next.viewValue),
        dateUtils.toMillis(next.selectedDate),
        next.startWeek,
        messages.previousMonth,
      ].join();
      if (shown?.key === key && shown.dateUtils === dateUtils) return;
      shown = { key, dateUtils };
      // a day picked from the keyboard: the focus stays on the grid, on the day now shown
      const active = document.activeElement;
      const focus = active !== null && picker.element.contains(active);
      picker.open(
        {
          dateUtils,
          view: next.view,
          viewValue: next.viewValue,
          selectedDate: next.selectedDate,
          startWeek: next.startWeek,
          // the month in every view
          level: "days",
        },
        messages,
        focus
      );
    },
    setOpen(open) {
      if (!offcanvas) return;
      element.classList.toggle("ww-sidebar--open", open);
      backdrop?.classList.toggle("ww-sidebar-backdrop--open", open);
      // out of the tab order and of the accessibility tree while it is hidden
      element.toggleAttribute("inert", !open);
      if (open) element.focus({ preventScroll: true });
    },
    destroy() {
      element.remove();
      backdrop?.remove();
    },
  };
}

/** A cross: the button that closes a sidebar that slides in. */
function crossIcon(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "ww-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M4 4l8 8M12 4l-8 8");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.6");
  path.setAttribute("stroke-linecap", "round");
  svg.append(path);
  return svg;
}

import {
  getDatePickerLabels,
  getDatePickerModel,
  moveDatePickerFocus,
  openDatePicker,
  pickDatePicker,
  shiftDatePicker,
  zoomInDatePicker,
  zoomOutDatePicker,
  type CalendarDate,
  type CalendarMessages,
  type DatePickerCell,
  type DatePickerContext,
  type DatePickerState,
} from "@weekwise/core";

import { chevron, h } from "../dom";

export interface DatePickerOptions {
  /** A date picked at the picker's own level. */
  onCommit: (date: CalendarDate) => void;
  /** Escape at the picker's own level. Without it the picker is always open: the key is the page's. */
  onClose?: () => void;
}

/** The days, months or years of a date picker: in the navigator's popover, or in the sidebar. */
export interface DatePicker {
  /** Its header and grid; its keys are handled on it. */
  readonly element: HTMLElement;
  /**
   * Shows the picker of the calendar `pickerCtx`, opened at its anchor; with `focus`, the focused
   * cell takes the focus.
   */
  open(pickerCtx: DatePickerContext<CalendarDate>, messages: CalendarMessages, focus: boolean): void;
  /** Draws it again as it is, on another day: the period it was paged to and its focus stay. */
  refresh(): void;
}

/**
 * A date picker over the model of `@weekwise/core`: it pages, zooms and moves its focus by keyboard.
 * Its header is made once and updated in place, so a header button keeps the focus as it pages.
 */
export function createDatePicker({ onCommit, onClose }: DatePickerOptions): DatePicker {
  let pickerCtx: DatePickerContext<CalendarDate> | null = null;
  let messages: CalendarMessages | null = null;
  let state: DatePickerState<CalendarDate> | null = null;

  /** Shows `next`; with `focus`, the focused cell takes the focus (keyboard, or a cell replaced). */
  const show = (next: DatePickerState<CalendarDate>, focus: boolean) => {
    state = next;
    render();
    if (focus) body.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  };

  const pick = (date: CalendarDate) => {
    if (!pickerCtx || !state) return;
    const result = pickDatePicker(pickerCtx, state, date);
    if (result.type === "zoom") show(result.state, true);
    else onCommit(result.date);
  };

  const handleKey = (event: Event) => {
    const e = event as KeyboardEvent;
    if (!pickerCtx || !state) return;
    if (e.key === "Escape") {
      const zoomed = zoomInDatePicker(pickerCtx, state);
      // always open: the key is the page's, e.g. for the drawer it is in
      if (!zoomed && !onClose) return;
      e.preventDefault();
      e.stopPropagation();
      return zoomed ? show(zoomed, true) : onClose?.();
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

  const navButton = (direction: -1 | 1) =>
    h(
      "button",
      {
        type: "button",
        class: "ww-popover__nav",
        onclick: () => {
          if (pickerCtx && state) show(shiftDatePicker(pickerCtx, state, direction), false);
        },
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
      const zoomed = pickerCtx && state && zoomOutDatePicker(pickerCtx, state);
      if (zoomed) show(zoomed, false);
    },
  });
  const body = h("div", null);

  const setAttribute = (element: Element, name: string, value: string | null) => {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  };

  function render() {
    if (!pickerCtx || !messages || !state) return;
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

  const element = h(
    "div",
    { class: "ww-date-picker", onkeydown: handleKey },
    h("div", { class: "ww-popover__header" }, prevButton, titleButton, nextButton),
    body
  );

  return {
    element,
    open(nextCtx, nextMessages, focus) {
      pickerCtx = nextCtx;
      messages = nextMessages;
      show(openDatePicker(nextCtx), focus);
    },
    refresh() {
      if (state) show(state, body.contains(document.activeElement));
    },
  };
}

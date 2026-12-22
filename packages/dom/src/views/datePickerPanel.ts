import type { CalendarDate, DateAdapter } from "@weekwise/core";

import { h } from "../dom";
import type { DatePickerOptions } from "../types";
import type { ViewContext } from "./context";
import { createDatePicker } from "./datePicker";

/** The calendar's date picker, always open, for the page's own place: updated on every render of the calendar. */
export interface DatePickerPanel {
  readonly element: HTMLElement;
  /** Follows the calendar: it shows the period it shows, at its view's level, in its language. */
  update(ctx: ViewContext): void;
}

/** The date picker of `datePicker()` in `renderDateNavigator`: a pick moves the calendar there. */
export function createDatePickerPanel({ compact = false, onPick }: DatePickerOptions = {}): DatePickerPanel {
  let ctx: ViewContext | null = null;
  // what it was last opened on: it is opened again only when the calendar moves
  let shown: { key: string; dateUtils: DateAdapter<CalendarDate>; today: number } | null = null;

  const picker = createDatePicker({
    onCommit: (date) => {
      // the day itself, not its period's first: it stays selected in the other views
      ctx?.setViewValue(date);
      onPick?.();
    },
  });
  const element = h(
    "div",
    { class: compact ? "ww-date-picker-panel ww-date-picker-panel--compact" : "ww-date-picker-panel" },
    picker.element
  );

  return {
    element,
    update(next) {
      ctx = next;
      const { dateUtils, messages } = next;
      const key = [
        next.view,
        dateUtils.toMillis(next.viewValue),
        dateUtils.toMillis(next.selectedDate),
        next.startWeek,
        next.shownDays.count,
        next.shownDays.hidden,
        next.shownDays.agendaPeriod,
        messages.previousMonth,
      ].join();
      const today = dateUtils.toMillis(dateUtils.getToday());
      if (shown?.key === key && shown.dateUtils === dateUtils) {
        // past midnight: the mark of today moves
        if (shown.today !== today) picker.refresh();
        shown.today = today;
        return;
      }
      shown = { key, dateUtils, today };
      // a day picked from the keyboard: the focus stays on the grid, on the day now shown
      const active = document.activeElement;
      const focus = active !== null && picker.element.contains(active);
      picker.open(
        {
          dateUtils,
          view: next.view,
          viewValue: next.viewValue,
          selectedDate: next.selectedDate,
          // at the view's level: days for the day and week views, months, years
          startWeek: next.startWeek,
          shown: next.shownDays,
        },
        messages,
        focus
      );
    },
  };
}

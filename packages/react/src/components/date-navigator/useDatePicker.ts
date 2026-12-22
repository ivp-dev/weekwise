import type { CalendarDate, DatePickerContext, DatePickerState } from "@weekwise/core";
import {
  getDatePickerModel,
  moveDatePickerFocus,
  openDatePicker,
  pickDatePicker,
  shiftDatePicker,
  zoomInDatePicker,
  zoomOutDatePicker,
} from "@weekwise/core";
import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { useCalendarDateUtils } from "../../date-localization";
import { useEventCallback, useIsomorphicLayoutEffect, useToday } from "../../hooks";
import { useCalendarContext } from "../../contexts/CalendarContext";

export type UseDatePickerParams = {
  /** The focused cell takes the focus when the picker opens (opened from the keyboard). */
  autoFocus: boolean;
  /** A date picked at the view's own level. */
  onCommit: (date: CalendarDate) => void;
  /** Escape at the view's own level. Without it the picker is always open: the key is the page's. */
  onClose?: () => void;
  /**
   * Opens again on the calendar's period whenever it moves: a picker that stays mounted, as the
   * sidebar's month. One mounted when it opens shows what it was opened on.
   */
  follow?: boolean;
};

/**
 * The date picker's state over the model of `@weekwise/core`: the picker opens at the calendar
 * view's level, pages, zooms and moves its focus by keyboard. Mount it when the picker opens.
 */
export default function useDatePicker({ autoFocus, onCommit, onClose, follow = false }: UseDatePickerParams) {
  const { view, viewValue, selectedDate, startWeek, shownDays } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  // by their time: the page may give the same date as a new object on each render, and the picker
  // must not go back to the calendar's period then
  const viewTime = dateUtils.toMillis(viewValue);
  const selectedTime = dateUtils.toMillis(selectedDate);
  const pickerCtx = useMemo<DatePickerContext<CalendarDate>>(
    () => ({
      dateUtils,
      view,
      viewValue: dateUtils.fromMillis(viewTime),
      selectedDate: dateUtils.fromMillis(selectedTime),
      startWeek,
      shown: shownDays,
    }),
    [dateUtils, selectedTime, shownDays, startWeek, view, viewTime]
  );
  useToday();

  const [state, setState] = useState(() => openDatePicker(pickerCtx));
  // it marks today: made on each render, and rendered past midnight
  const model = getDatePickerModel(pickerCtx, state);
  /** The cell with the one tab stop of the grid: the only cell with a ref. */
  const focusedCellRef = useRef<HTMLButtonElement | null>(null);
  // set with a state that must move the focus to its focused cell (keyboard, or the cell replaced)
  const focusRequest = useRef(autoFocus);

  // the calendar moved: the picker shows its new period; a day picked from the keyboard keeps the
  // focus on the grid, on the day now shown
  const shownCtx = useRef(pickerCtx);
  useIsomorphicLayoutEffect(() => {
    if (!follow || shownCtx.current === pickerCtx) return;
    shownCtx.current = pickerCtx;
    const cell = focusedCellRef.current;
    focusRequest.current = cell !== null && cell === cell.ownerDocument.activeElement;
    setState(openDatePicker(pickerCtx));
  }, [follow, pickerCtx]);

  useIsomorphicLayoutEffect(() => {
    if (!focusRequest.current) return;
    focusRequest.current = false;
    focusedCellRef.current?.focus({ preventScroll: true });
  }, [model]);

  const show = (next: DatePickerState<CalendarDate>, focus: boolean) => {
    focusRequest.current = focus;
    setState(next);
  };

  const pick = useEventCallback((date: CalendarDate) => {
    const result = pickDatePicker(pickerCtx, state, date);
    if (result.type === "zoom") show(result.state, true);
    else onCommit(result.date);
  });

  const shift = useEventCallback((direction: -1 | 1) => show(shiftDatePicker(pickerCtx, state, direction), false));

  const zoomOut = useEventCallback(() => {
    const zoomed = zoomOutDatePicker(pickerCtx, state);
    if (zoomed) show(zoomed, false);
  });

  /** Keys of the whole picker: Escape zooms back in, then closes. */
  const handleKeyDown = useEventCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape") return;
    const zoomed = zoomInDatePicker(pickerCtx, state);
    // always open: the key is the page's, e.g. for the drawer it is in
    if (!zoomed && !onClose) return;
    event.preventDefault();
    event.stopPropagation();
    if (zoomed) show(zoomed, true);
    else onClose?.();
  });

  /** Keys of the grid: arrows, Home, End, Page Up and Page Down move the focus. */
  const handleGridKeyDown = useEventCallback((event: KeyboardEvent<HTMLElement>) => {
    const moved = moveDatePickerFocus(pickerCtx, state, event.key, event.shiftKey);
    if (!moved) return;
    event.preventDefault();
    show(moved, true);
  });

  return { model, focusedCellRef, pick, shift, zoomOut, handleKeyDown, handleGridKeyDown };
}

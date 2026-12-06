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
import { useEventCallback, useIsomorphicLayoutEffect, useRefList } from "../../hooks";
import { useCalendarContext } from "../../contexts/CalendarContext";

export type UseDatePickerParams = {
  /** The focused cell takes the focus when the picker opens (opened from the keyboard). */
  autoFocus: boolean;
  /** A date picked at the view's own level. */
  onCommit: (date: CalendarDate) => void;
  /** Escape at the view's own level. */
  onClose: () => void;
};

/**
 * The date picker's state over the model of `@weekwise/core`: the picker opens at the calendar
 * view's level, pages, zooms and moves its focus by keyboard. Mount it when the picker opens.
 */
export default function useDatePicker({ autoFocus, onCommit, onClose }: UseDatePickerParams) {
  const { view, viewValue, selectedDate, startWeek } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  const pickerCtx = useMemo<DatePickerContext<CalendarDate>>(
    () => ({ dateUtils, view, viewValue, selectedDate, startWeek }),
    [dateUtils, selectedDate, startWeek, view, viewValue]
  );

  const [state, setState] = useState(() => openDatePicker(pickerCtx));
  const model = useMemo(() => getDatePickerModel(pickerCtx, state), [pickerCtx, state]);
  const cells = useRefList<HTMLButtonElement>();
  // set with a state that must move the focus to its focused cell (keyboard, or the cell replaced)
  const focusRequest = useRef(autoFocus);

  useIsomorphicLayoutEffect(() => {
    if (!focusRequest.current) return;
    focusRequest.current = false;
    const index = model.rows.flat().findIndex((cell) => cell.isFocused);
    cells.elements.current[index]?.focus({ preventScroll: true });
  }, [cells, model]);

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
    event.preventDefault();
    event.stopPropagation();
    const zoomed = zoomInDatePicker(pickerCtx, state);
    if (zoomed) show(zoomed, true);
    else onClose();
  });

  /** Keys of the grid: arrows, Home, End, Page Up and Page Down move the focus. */
  const handleGridKeyDown = useEventCallback((event: KeyboardEvent<HTMLElement>) => {
    const moved = moveDatePickerFocus(pickerCtx, state, event.key, event.shiftKey);
    if (!moved) return;
    event.preventDefault();
    show(moved, true);
  });

  return { model, refAt: cells.refAt, pick, shift, zoomOut, handleKeyDown, handleGridKeyDown };
}

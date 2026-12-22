import { useEffect, useState } from "react";

import { useControlled, useEventCallback } from "../hooks";
import {
  ALL_DAYS,
  getViewChangeTarget,
  isDevEnvironment,
  normalizeViewValue,
  resolveView,
  transferDay,
} from "@weekwise/core";
import type { DateUtils, ShownDays, WeekDay } from "@weekwise/core";

import type { CalendarView, UseCalendarValueParams } from "../Calendar.types";

/** The inputs a view value is anchored to. */
type Anchor<TDate> = { view: CalendarView; startWeek: WeekDay; shownDays: ShownDays; dateUtils: DateUtils<TDate> };

/** A day anchored to `from`, under the adapter of `to`. */
function transfer<TDate>(from: Anchor<TDate>, to: Anchor<TDate>, date: TDate): TDate {
  // another adapter (e.g. another time zone): keep the day the user saw
  return from.dateUtils === to.dateUtils ? date : transferDay(from.dateUtils, to.dateUtils, date);
}

/** Moves a view value anchored to `from` over to `to`; `selectedDate` is already under `to`. */
function reanchor<TDate>(from: Anchor<TDate>, to: Anchor<TDate>, value: TDate, selectedDate: TDate): TDate {
  const day = transfer(from, to, value);
  // On a view switch, anchor on the selected day, else on today / the middle of the
  // week instead of the first visible day, so week → month does not jump to the
  // previous month. A new first day of the week (e.g. another locale) re-anchors the
  // same way: the old first day may belong to the previous week under the new one.
  const isSamePeriod = from.view === to.view && from.startWeek === to.startWeek && from.shownDays === to.shownDays;
  return isSamePeriod
    ? normalizeViewValue(to.dateUtils, to.view, day, to.startWeek, to.shownDays)
    : getViewChangeTarget(
        to.dateUtils,
        from.view,
        to.view,
        day,
        to.startWeek,
        selectedDate,
        to.shownDays,
        from.shownDays
      );
}

export default function useCalendarValue<TDate>(params: UseCalendarValueParams<TDate>) {
  const {
    views,
    view,
    defaultView,
    startWeek,
    shownDays = ALL_DAYS,
    viewValue,
    defaultViewValue,
    dateUtils,
    onChangeView,
    onChangeViewValue,
  } = params;

  const [requestedView, setControlledView] = useControlled<CalendarView>({
    controlled: view,
    default: defaultView,
    initialState: "week",
  });
  // a view that is not offered shows as week, or the first view offered
  const controlledView = resolveView(views, requestedView);

  const isViewOffered = view === undefined || views.includes(view);
  useEffect(() => {
    if (isDevEnvironment && !isViewOffered) {
      console.warn(`Calendar: the ${view} view is not among the calendar's views; ${controlledView} is shown.`);
    }
  }, [controlledView, isViewOffered, view]);

  const [controlledViewValue, setControlledViewValue] = useControlled({
    controlled: viewValue,
    initialState: normalizeViewValue(dateUtils, controlledView, defaultViewValue, startWeek, shownDays),
  });

  // The day the user last picked or moved to, as the view value would be without
  // aligning it to the view: switching views keeps it, as the next view opens on it.
  const [selectedDate, setSelectedDate] = useState(() => defaultViewValue ?? viewValue ?? dateUtils.getToday());

  // The inputs the value was last anchored to: when props change them, re-anchor
  // during render, so the stale value is never shown.
  const [anchoredTo, setAnchoredTo] = useState<Anchor<TDate>>({
    view: controlledView,
    startWeek,
    shownDays,
    dateUtils,
  });
  if (
    anchoredTo.view !== controlledView ||
    anchoredTo.startWeek !== startWeek ||
    anchoredTo.shownDays !== shownDays ||
    anchoredTo.dateUtils !== dateUtils
  ) {
    const anchor = { view: controlledView, startWeek, shownDays, dateUtils };
    const selected = transfer(anchoredTo, anchor, selectedDate);
    setAnchoredTo(anchor);
    setSelectedDate(selected);
    // a controlled value is the parent's to change
    setControlledViewValue(reanchor(anchoredTo, anchor, controlledViewValue, selected));
  }

  /** Shows the period of `view` at `newValue`, leaving the selected day as it is. */
  const showViewValue = (newValue: TDate, view: CalendarView) => {
    const value = normalizeViewValue(dateUtils, view, newValue, startWeek, shownDays);
    setControlledViewValue(value);
    onChangeViewValue?.(value, view);
  };

  const changeViewValue = useEventCallback((newValue: TDate, view: CalendarView) => {
    // e.g. a day picked in the year view opens its week, and stays selected
    setSelectedDate(newValue);
    showViewValue(newValue, view);
  });

  const changeView = useEventCallback((newView: CalendarView) => {
    if (!views.includes(newView)) return;
    setControlledView(newView);
    onChangeView?.(newView);
    if (newView === controlledView) return;
    const anchor = { view: newView, startWeek, shownDays, dateUtils };
    setAnchoredTo(anchor);
    showViewValue(reanchor(anchoredTo, anchor, controlledViewValue, selectedDate), newView);
  });

  return {
    view: controlledView,
    viewValue: controlledViewValue,
    selectedDate,
    changeViewValue,
    changeView,
  };
}

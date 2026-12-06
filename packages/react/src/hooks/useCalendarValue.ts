import { useEffect, useState } from "react";

import { useControlled, useEventCallback } from "../hooks";
import { getViewChangeTarget, isDevEnvironment, normalizeViewValue, resolveView, transferDay } from "@weekwise/core";
import type { DateUtils, WeekDay } from "@weekwise/core";

import type { CalendarView, UseCalendarValueParams } from "../Calendar.types";

/** The inputs a view value is anchored to. */
type Anchor<TDate> = { view: CalendarView; startWeek: WeekDay; dateUtils: DateUtils<TDate> };

/** Moves a view value anchored to `from` over to `to`. */
function reanchor<TDate>(from: Anchor<TDate>, to: Anchor<TDate>, value: TDate): TDate {
  // another adapter (e.g. another time zone): keep the day the user saw
  const day = from.dateUtils === to.dateUtils ? value : transferDay(from.dateUtils, to.dateUtils, value);
  // On a view switch, anchor on today / the middle of the week instead of the
  // first visible day, so week → month does not jump to the previous month.
  // A new first day of the week (e.g. another locale) re-anchors the same way:
  // the old first day may belong to the previous week under the new one.
  return from.view === to.view && from.startWeek === to.startWeek
    ? normalizeViewValue(to.dateUtils, to.view, day, to.startWeek)
    : getViewChangeTarget(to.dateUtils, from.view, to.view, day, to.startWeek);
}

export default function useCalendarValue<TDate>(params: UseCalendarValueParams<TDate>) {
  const {
    views,
    view,
    defaultView,
    startWeek,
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
    initialState: normalizeViewValue(dateUtils, controlledView, defaultViewValue, startWeek),
  });

  // The inputs the value was last anchored to: when props change them, re-anchor
  // during render, so the stale value is never shown.
  const [anchoredTo, setAnchoredTo] = useState<Anchor<TDate>>({ view: controlledView, startWeek, dateUtils });
  if (anchoredTo.view !== controlledView || anchoredTo.startWeek !== startWeek || anchoredTo.dateUtils !== dateUtils) {
    const anchor = { view: controlledView, startWeek, dateUtils };
    setAnchoredTo(anchor);
    // a controlled value is the parent's to change
    setControlledViewValue(reanchor(anchoredTo, anchor, controlledViewValue));
  }

  const changeViewValue = useEventCallback((newValue: TDate, view: CalendarView) => {
    // e.g. a day picked in the year view opens its week
    const value = normalizeViewValue(dateUtils, view, newValue, startWeek);
    setControlledViewValue(value);
    onChangeViewValue?.(value, view);
  });

  const changeView = useEventCallback((newView: CalendarView) => {
    if (!views.includes(newView)) return;
    setControlledView(newView);
    onChangeView?.(newView);
    if (newView === controlledView) return;
    const anchor = { view: newView, startWeek, dateUtils };
    setAnchoredTo(anchor);
    changeViewValue(reanchor(anchoredTo, anchor, controlledViewValue), newView);
  });

  return {
    view: controlledView,
    viewValue: controlledViewValue,
    changeViewValue,
    changeView,
  };
}

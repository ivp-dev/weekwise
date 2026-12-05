import { useCallback, useEffect, useRef } from "react";

import { useControlled, useCurrentRef, useEventCallback } from "../hooks";
import { getViewChangeTarget, isDevEnvironment, normalizeViewValue, resolveView, transferDay } from "@weekwise/core";

import type { CalendarView, UseCalendarValueParams } from "../Calendar.types";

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

  const calculateViewValue = useCallback(
    (view: CalendarView, viewValue?: TDate) => normalizeViewValue(dateUtils, view, viewValue, startWeek),
    [dateUtils, startWeek]
  );

  const [controlledViewValue, setControlledViewValue] = useControlled({
    controlled: viewValue,
    default: defaultViewValue,
    initialState: calculateViewValue(controlledView),
  });

  const changeViewValue = useEventCallback((newValue: TDate, view: CalendarView) => {
    setControlledViewValue(newValue);
    onChangeViewValue?.(newValue, view);
  });

  const changeView = useEventCallback((newView: CalendarView) => {
    if (!views.includes(newView)) return;
    setControlledView(newView);
    onChangeView?.(newView);
  });

  const currentViewValueRef = useCurrentRef(controlledViewValue);
  const previousViewRef = useRef(controlledView);
  const previousStartWeekRef = useRef(startWeek);
  const previousDateUtilsRef = useRef(dateUtils);
  useEffect(() => {
    const fromView = previousViewRef.current;
    const startWeekChanged = previousStartWeekRef.current !== startWeek;
    // another adapter (e.g. another time zone): keep the day the user saw
    const previousDateUtils = previousDateUtilsRef.current;
    const viewValue =
      previousDateUtils === dateUtils
        ? currentViewValueRef.current
        : transferDay(previousDateUtils, dateUtils, currentViewValueRef.current);
    previousViewRef.current = controlledView;
    previousStartWeekRef.current = startWeek;
    previousDateUtilsRef.current = dateUtils;
    // On a view switch, anchor on today / the middle of the week instead of the
    // first visible day, so week → month does not jump to the previous month.
    // A new first day of the week (e.g. another locale) re-anchors the same way:
    // the old first day may belong to the previous week under the new one.
    const nextValue =
      fromView === controlledView && !startWeekChanged
        ? calculateViewValue(controlledView, viewValue)
        : getViewChangeTarget(dateUtils, fromView, controlledView, viewValue, startWeek);
    changeViewValue(nextValue, controlledView);
  }, [calculateViewValue, changeViewValue, controlledView, currentViewValueRef, dateUtils, startWeek]);

  return {
    view: controlledView,
    viewValue: controlledViewValue,
    changeViewValue,
    changeView,
  };
}

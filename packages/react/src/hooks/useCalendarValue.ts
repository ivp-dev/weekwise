import { useCallback, useEffect, useRef } from "react";

import { useControlled, useCurrentRef, useEventCallback } from "../hooks";
import { getViewChangeTarget, mergeCallbacks, normalizeViewValue } from "@weekwise/core";

import type { CalendarView, UseCalendarValueParams } from "../Calendar.types";

export default function useCalendarValue(params: UseCalendarValueParams) {
  const {
    view,
    defaultView,
    startWeek,
    viewValue,
    defaultViewValue,
    dateUtils,
    onChangeView,
    onChangeViewValue,
  } = params;

  const [controlledView, setControlledView] = useControlled<CalendarView>({
    controlled: view,
    default: defaultView,
    initialState: "week",
  });

  const calculateViewValue = useCallback(
    (view: CalendarView, viewValue?: Date) =>
      normalizeViewValue(dateUtils, view, viewValue, startWeek),
    [dateUtils, startWeek]
  );

  const [controlledViewValue, setControlledViewValue] = useControlled({
    controlled: viewValue,
    default: defaultViewValue,
    initialState: calculateViewValue(controlledView),
  });

  const changeViewValue = useEventCallback((newValue: Date, view: CalendarView) => {
    setControlledViewValue(newValue);
    onChangeViewValue?.(newValue, view);
  });

  const changeView = useEventCallback(
    mergeCallbacks((newView: CalendarView) => {
      setControlledView(newView);
    }, onChangeView)
  );

  const currentViewValueRef = useCurrentRef(controlledViewValue);
  const previousViewRef = useRef(controlledView);
  const previousStartWeekRef = useRef(startWeek);
  useEffect(() => {
    const { current: viewValue } = currentViewValueRef;
    const fromView = previousViewRef.current;
    const startWeekChanged = previousStartWeekRef.current !== startWeek;
    previousViewRef.current = controlledView;
    previousStartWeekRef.current = startWeek;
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

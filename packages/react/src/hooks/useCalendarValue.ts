import { useCallback, useEffect } from "react";

import { useControlled, useCurrentRef, useEventCallback } from "../hooks";
import { mergeCallbacks } from "@weekwise/core";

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
  const { getStartOfWeek, getStartOfMonth, getToday } = dateUtils;

  const [controlledView, setControlledView] = useControlled<CalendarView>({
    controlled: view,
    default: defaultView,
    initialState: "week",
  });

  const calculateViewValue = useCallback(
    (view: CalendarView, viewValue = getToday()) => {
      switch (view) {
        case "month":
          return getStartOfMonth(viewValue);
        case "week":
          return getStartOfWeek(viewValue, startWeek);
        case "day":
        default:
          return viewValue;
      }
    },
    [getStartOfMonth, getStartOfWeek, getToday, startWeek]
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
  useEffect(() => {
    const { current: viewValue } = currentViewValueRef;
    changeViewValue(calculateViewValue(controlledView, viewValue), controlledView);
  }, [calculateViewValue, changeViewValue, controlledView, currentViewValueRef]);

  return {
    view: controlledView,
    viewValue: controlledViewValue,
    changeViewValue,
    changeView,
  };
}

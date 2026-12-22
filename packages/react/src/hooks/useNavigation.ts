import { getNavigationDay } from "@weekwise/core";

import { useEventCallback } from "../hooks";

import type { UseNavigationParams } from "../Calendar.types";

export default function useNavigation<TDate>(params: UseNavigationParams<TDate>) {
  const { dateUtils, view, viewValue, selectedDate = viewValue, shownDays, changeViewValue } = params;

  // the selected day moves by the step, so the next month opens on the same day
  const navigate = (direction: 1 | 0 | -1) => () =>
    changeViewValue(getNavigationDay(dateUtils, view, viewValue, selectedDate, direction, shownDays), view);

  return {
    goForward: useEventCallback(navigate(1)),
    goBackward: useEventCallback(navigate(-1)),
    goToday: useEventCallback(navigate(0)),
  };
}

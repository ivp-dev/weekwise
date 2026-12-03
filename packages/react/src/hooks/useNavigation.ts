import { useEventCallback } from "../hooks";

import type { UseNavigationParams } from "../Calendar.types";

export default function useNavigation(params: UseNavigationParams) {
  const { dateUtils, view, viewValue, changeViewValue, startWeek } = params;

  const { addDays, getStartOfWeek, addMonths, getStartOfMonth, getToday } = dateUtils;

  const getNavigationCallback = (viewValue: Date, direction: 1 | 0 | -1) => () => {
    let targetDate = viewValue;

    if (view === "day") {
      targetDate = addDays(viewValue, 1 * direction);
    } else if (view === "week") {
      targetDate = addDays(targetDate, 7 * direction);
      targetDate = getStartOfWeek(targetDate, startWeek);
    } else if (view === "month") {
      targetDate = addMonths(targetDate, 1 * direction);
      targetDate = getStartOfMonth(targetDate);
    }

    changeViewValue(targetDate, view);
  };

  return {
    goForward: useEventCallback(getNavigationCallback(viewValue, 1)),
    goBackward: useEventCallback(getNavigationCallback(viewValue, -1)),
    goToday: useEventCallback(getNavigationCallback(getToday(), 0)),
  };
}

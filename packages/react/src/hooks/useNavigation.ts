import { getNavigationTarget } from "@weekwise/core";

import { useEventCallback } from "../hooks";

import type { UseNavigationParams } from "../Calendar.types";

export default function useNavigation<TDate>(params: UseNavigationParams<TDate>) {
  const { dateUtils, view, viewValue, changeViewValue, startWeek } = params;

  const navigate = (from: TDate, direction: 1 | 0 | -1) => () =>
    changeViewValue(getNavigationTarget(dateUtils, view, from, direction, startWeek), view);

  return {
    goForward: useEventCallback(navigate(viewValue, 1)),
    goBackward: useEventCallback(navigate(viewValue, -1)),
    goToday: useEventCallback(navigate(dateUtils.getToday(), 0)),
  };
}

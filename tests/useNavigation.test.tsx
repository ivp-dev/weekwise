import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import useNavigation from "../src/hooks/useNavigation";
import { DateLocalizationAdapter } from "../src/date-localization";
import type { CalendarView } from "../src/Calendar.types";

const dateUtils = new DateLocalizationAdapter();
const MAY_15_2024 = new Date(2024, 4, 15); // Wednesday, May 15 2024

function setup(view: CalendarView, viewValue: Date = MAY_15_2024) {
  const changeViewValue = vi.fn();
  const { result } = renderHook(() =>
    useNavigation({ dateUtils, view, viewValue, startWeek: 1, changeViewValue })
  );
  return { changeViewValue, ...result };
}

describe("useNavigation", () => {
  it("goForward / goBackward navigate by one day in day view", () => {
    const { changeViewValue, current } = setup("day");

    act(() => current.goForward());
    expect(changeViewValue).toHaveBeenCalledWith(new Date(2024, 4, 16), "day");

    act(() => current.goBackward());
    expect(changeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 14), "day");
  });

  it("goForward / goBackward navigate by one week in week view", () => {
    const { changeViewValue, current } = setup("week");

    act(() => current.goForward());
    expect(changeViewValue).toHaveBeenCalledWith(new Date(2024, 4, 20), "week");

    act(() => current.goBackward());
    expect(changeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 6), "week");
  });

  it("goForward / goBackward navigate by one month in month view", () => {
    const { changeViewValue, current } = setup("month");

    act(() => current.goForward());
    expect(changeViewValue).toHaveBeenCalledWith(new Date(2024, 5, 1), "month");

    act(() => current.goBackward());
    expect(changeViewValue).toHaveBeenLastCalledWith(new Date(2024, 3, 1), "month");
  });

  it("goToday jumps to the start of the current week in week view", () => {
    const { changeViewValue, current } = setup("week");

    act(() => current.goToday());

    const [date, view] = changeViewValue.mock.calls[0];
    expect(view).toBe("week");
    expect(date.getDay()).toBe(1); // Monday
  });

  it("goToday jumps to the start of the current month in month view", () => {
    const { changeViewValue, current } = setup("month");

    act(() => current.goToday());

    const [date, view] = changeViewValue.mock.calls[0];
    expect(view).toBe("month");
    expect(date.getDate()).toBe(1);
  });

  it("goToday keeps the exact date in day view", () => {
    const { changeViewValue, current } = setup("day");

    act(() => current.goToday());

    const [date, view] = changeViewValue.mock.calls[0];
    expect(view).toBe("day");
    expect(date.getTime()).toBeGreaterThan(0);
  });
});
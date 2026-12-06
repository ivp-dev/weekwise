import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import useNavigation from "../src/hooks/useNavigation";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import type { CalendarView } from "../src/Calendar.types";

const dateUtils = new DateFnsAdapter();
const MAY_15_2024 = new Date(2024, 4, 15); // Wednesday, May 15 2024

function setup(view: CalendarView, viewValue: Date = MAY_15_2024, selectedDate?: Date) {
  const changeViewValue = vi.fn();
  const { result } = renderHook(() =>
    useNavigation({ dateUtils, view, viewValue, selectedDate, startWeek: 1, changeViewValue })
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

  it("goForward / goBackward move the selected day by one week in week view", () => {
    // the week of May 13, with Wednesday May 15 selected
    const { changeViewValue, current } = setup("week", new Date(2024, 4, 13), MAY_15_2024);

    act(() => current.goForward());
    expect(changeViewValue).toHaveBeenCalledWith(new Date(2024, 4, 22), "week");

    act(() => current.goBackward());
    expect(changeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 8), "week");
  });

  it("goForward / goBackward move the selected day by one month in month view", () => {
    const { changeViewValue, current } = setup("month", new Date(2024, 4, 1), MAY_15_2024);

    act(() => current.goForward());
    expect(changeViewValue).toHaveBeenCalledWith(new Date(2024, 5, 15), "month");

    act(() => current.goBackward());
    expect(changeViewValue).toHaveBeenLastCalledWith(new Date(2024, 3, 15), "month");
  });

  it("moves the view value when the selected day is out of the period shown", () => {
    // e.g. the parent showed June: the selected day in May no longer counts
    const { changeViewValue, current } = setup("month", new Date(2024, 5, 1), MAY_15_2024);

    act(() => current.goForward());
    expect(changeViewValue).toHaveBeenCalledWith(new Date(2024, 6, 1), "month");
  });

  it("goToday selects today", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 3, 10));
    const { changeViewValue, current } = setup("month", new Date(2024, 4, 1), MAY_15_2024);

    act(() => current.goToday());

    expect(changeViewValue).toHaveBeenCalledWith(new Date(2026, 11, 3), "month");
    vi.useRealTimers();
  });

  it("goToday keeps the exact date in day view", () => {
    const { changeViewValue, current } = setup("day");

    act(() => current.goToday());

    const [date, view] = changeViewValue.mock.calls[0];
    expect(view).toBe("day");
    expect(date.getTime()).toBeGreaterThan(0);
  });
});

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import useCalendarValue from "../src/hooks/useCalendarValue";
import { DateLocalizationAdapter } from "../src/date-localization";

const dateUtils = new DateLocalizationAdapter();
const MAY_15_2024 = new Date(2024, 4, 15); // Wednesday, May 15 2024

describe("useCalendarValue", () => {
  it("defaults to the week view when uncontrolled", () => {
    const { result } = renderHook(() => useCalendarValue({ dateUtils, startWeek: 1 }));

    expect(result.current.view).toBe("week");
    // the week view value is normalized to the start of the week (Monday)
    expect(result.current.viewValue.getDay()).toBe(1);
  });

  it("respects the defaultView prop", () => {
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, defaultView: "month" })
    );

    expect(result.current.view).toBe("month");
  });

  it("respects the defaultViewValue prop", () => {
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, defaultView: "day", defaultViewValue: MAY_15_2024 })
    );

    expect(result.current.viewValue).toEqual(MAY_15_2024);
  });

  it("switches the view when uncontrolled", () => {
    const onChangeView = vi.fn();
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, onChangeView })
    );

    act(() => result.current.changeView("month"));

    expect(result.current.view).toBe("month");
    expect(onChangeView).toHaveBeenCalledWith("month");
  });

  it("keeps the controlled view until the prop changes", () => {
    const onChangeView = vi.fn();
    const { result, rerender } = renderHook(
      ({ view }: { view?: "day" | "week" | "month" }) =>
        useCalendarValue({ dateUtils, startWeek: 1, view, onChangeView }),
      { initialProps: { view: "week" } }
    );

    expect(result.current.view).toBe("week");

    act(() => result.current.changeView("day"));
    expect(onChangeView).toHaveBeenCalledWith("day");
    expect(result.current.view).toBe("week");

    rerender({ view: "day" });
    expect(result.current.view).toBe("day");
  });

  it("updates the view value when uncontrolled", () => {
    const onChangeViewValue = vi.fn();
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, onChangeViewValue })
    );

    act(() => result.current.changeViewValue(new Date(2024, 5, 1), "month"));

    expect(result.current.viewValue).toEqual(new Date(2024, 5, 1));
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 5, 1), "month");
  });

  it("keeps the controlled view value until the prop changes", () => {
    const onChangeViewValue = vi.fn();
    const { result, rerender } = renderHook(
      ({ viewValue }: { viewValue?: Date }) =>
        useCalendarValue({ dateUtils, startWeek: 1, viewValue, onChangeViewValue }),
      { initialProps: { viewValue: MAY_15_2024 } }
    );

    expect(result.current.viewValue).toEqual(MAY_15_2024);

    act(() => result.current.changeViewValue(new Date(2024, 5, 1), "month"));
    expect(result.current.viewValue).toEqual(MAY_15_2024);

    rerender({ viewValue: new Date(2024, 5, 1) });
    expect(result.current.viewValue).toEqual(new Date(2024, 5, 1));
  });

  it("normalizes the view value to the start of the week when switching to week view", () => {
    const onChangeViewValue = vi.fn();
    const { result } = renderHook(() =>
      useCalendarValue({
        dateUtils,
        startWeek: 1,
        defaultView: "day",
        defaultViewValue: MAY_15_2024,
        onChangeViewValue,
      })
    );

    act(() => result.current.changeView("week"));

    expect(result.current.viewValue).toEqual(new Date(2024, 4, 13)); // Monday
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 13), "week");
  });

  it("normalizes the view value to the start of the month when switching to month view", () => {
    const onChangeViewValue = vi.fn();
    const { result } = renderHook(() =>
      useCalendarValue({
        dateUtils,
        startWeek: 1,
        defaultView: "day",
        defaultViewValue: MAY_15_2024,
        onChangeViewValue,
      })
    );

    act(() => result.current.changeView("month"));

    expect(result.current.viewValue).toEqual(new Date(2024, 4, 1));
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 1), "month");
  });
});
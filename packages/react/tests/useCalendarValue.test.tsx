import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import useCalendarValue from "../src/hooks/useCalendarValue";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import { ALL_VIEWS } from "@weekwise/core";

const dateUtils = new DateFnsAdapter();
const MAY_15_2024 = new Date(2024, 4, 15); // Wednesday, May 15 2024

describe("useCalendarValue", () => {
  it("defaults to the week view when uncontrolled", () => {
    const { result } = renderHook(() => useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS }));

    expect(result.current.view).toBe("week");
    // the week view value is normalized to the start of the week (Monday)
    expect(result.current.viewValue.getDay()).toBe(1);
  });

  it("respects the defaultView prop", () => {
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, defaultView: "month" })
    );

    expect(result.current.view).toBe("month");
  });

  it("respects the defaultViewValue prop", () => {
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, defaultView: "day", defaultViewValue: MAY_15_2024 })
    );

    expect(result.current.viewValue).toEqual(MAY_15_2024);
  });

  it("switches the view when uncontrolled", () => {
    const onChangeView = vi.fn();
    const { result } = renderHook(() => useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, onChangeView }));

    act(() => result.current.changeView("month"));

    expect(result.current.view).toBe("month");
    expect(onChangeView).toHaveBeenCalledWith("month");
  });

  it("switches only to an offered view", () => {
    const onChangeView = vi.fn();
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, views: ["week", "month"], onChangeView })
    );

    act(() => result.current.changeView("day"));

    expect(result.current.view).toBe("week");
    expect(onChangeView).not.toHaveBeenCalled();
  });

  it("shows week, or the first view offered, in place of a view not offered", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result, rerender } = renderHook(
      ({ views }: { views: readonly ("day" | "week" | "month")[] }) =>
        useCalendarValue({ dateUtils, startWeek: 1, views, view: "day" }),
      { initialProps: { views: ["week", "month"] } }
    );
    expect(result.current.view).toBe("week");

    rerender({ views: ["month"] });
    expect(result.current.view).toBe("month");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("keeps the controlled view until the prop changes", () => {
    const onChangeView = vi.fn();
    const { result, rerender } = renderHook(
      ({ view }: { view?: "day" | "week" | "month" }) =>
        useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, view, onChangeView }),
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
      useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, onChangeViewValue })
    );

    act(() => result.current.changeViewValue(new Date(2024, 5, 1), "month"));

    expect(result.current.viewValue).toEqual(new Date(2024, 5, 1));
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 5, 1), "month");
  });

  it("keeps the controlled view value until the prop changes", () => {
    const onChangeViewValue = vi.fn();
    const { result, rerender } = renderHook(
      ({ viewValue }: { viewValue?: Date }) =>
        useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, viewValue, onChangeViewValue }),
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
        views: ALL_VIEWS,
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
        views: ALL_VIEWS,
        defaultView: "day",
        defaultViewValue: MAY_15_2024,
        onChangeViewValue,
      })
    );

    act(() => result.current.changeView("month"));

    expect(result.current.viewValue).toEqual(new Date(2024, 4, 1));
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 1), "month");
  });

  it("keeps a day opened in another view, though today is in the same period", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 4, 20, 10));
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, defaultView: "year" })
    );
    expect(result.current.viewValue).toEqual(new Date(2024, 0, 1));

    act(() => {
      result.current.changeView("week");
      result.current.changeViewValue(MAY_15_2024, "week");
    });

    expect(result.current.view).toBe("week");
    expect(result.current.viewValue).toEqual(new Date(2024, 4, 13));
    vi.useRealTimers();
  });

  it("anchors a plain view switch on today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 4, 20, 10));
    const { result } = renderHook(() =>
      useCalendarValue({ dateUtils, startWeek: 1, views: ALL_VIEWS, defaultView: "year" })
    );

    act(() => result.current.changeView("month"));

    expect(result.current.viewValue).toEqual(new Date(2024, 4, 1));
    vi.useRealTimers();
  });
});

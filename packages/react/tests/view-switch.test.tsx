import { act, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import Calendar from "../src/Calendar";
import CalendarBase from "../src/CalendarBase";
import { dayView, monthView, weekView, yearView } from "../src/views";

import { renderWithLocalization } from "./test-utils";

const dateUtils = new DateFnsAdapter();

afterEach(() => vi.useRealTimers());

it("keeps today in view when switching week → month → week across months", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 3, 10)); // Thu 3 Dec 2026, week starts Mon 30 Nov
  const onChangeViewValue = vi.fn();
  renderWithLocalization(<Calendar onChangeViewValue={onChangeViewValue} renderEvent={() => null} />);

  act(() => screen.getByRole("button", { name: "Month" }).click());
  expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 11, 1), "month");
  expect(screen.getByRole("button", { name: /^Choose date/ }).textContent).toContain("December 2026");

  act(() => screen.getByRole("button", { name: "Week" }).click());
  expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 10, 30), "week");
});

describe("the selected day", () => {
  const views = { day: dayView(), week: weekView(), month: monthView(), year: yearView() };
  const dateLong = (date: Date) => dateUtils.format(date, "dateLong");

  function renderAll(onChangeViewValue = vi.fn()) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 3, 10)); // Thu 3 Dec 2026
    renderWithLocalization(
      <CalendarBase
        defaultView="year"
        startWeek={1}
        views={views}
        onChangeViewValue={onChangeViewValue}
        renderEvent={() => null}
      />
    );
    return onChangeViewValue;
  }

  const tab = (name: string) => act(() => screen.getByRole("button", { name }).click());

  it("stays when switching views: a day picked in the year opens again from the month", () => {
    const onChangeViewValue = renderAll();

    act(() => screen.getByRole("button", { name: dateLong(new Date(2026, 2, 18)) }).click());
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 2, 18), "day");

    tab("Month");
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 2, 1), "month");
    tab("Day");
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 2, 18), "day");
    tab("Week");
    // the week of Wednesday 18 March
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 2, 16), "week");
    tab("Year");
    tab("Day");
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 2, 18), "day");
  });

  it("moves with the arrows: the next month keeps its day", () => {
    const onChangeViewValue = renderAll();

    act(() => screen.getByRole("button", { name: dateLong(new Date(2026, 2, 18)) }).click());
    tab("Month");
    act(() => screen.getByRole("button", { name: "Next" }).click());
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 3, 1), "month");
    tab("Day");
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 3, 18), "day");
  });

  it("opens in the day view from a day's number in the month view", () => {
    const onChangeViewValue = renderAll();

    tab("Month");
    act(() => screen.getByRole("button", { name: dateLong(new Date(2026, 11, 22)) }).click());
    expect(screen.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "true");
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 11, 22), "day");
  });

  it("opens in the day view from a day's header in the week view", () => {
    const onChangeViewValue = renderAll();

    tab("Week");
    act(() => screen.getByRole("button", { name: `5 Sat, ${dateLong(new Date(2026, 11, 5))}` }).click());
    expect(screen.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "true");
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 11, 5), "day");
  });
});

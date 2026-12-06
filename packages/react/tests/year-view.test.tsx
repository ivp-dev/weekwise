import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import Calendar from "../src/Calendar";
import CalendarBase from "../src/CalendarBase";
import { dayView, monthView, weekView, yearView } from "../src/views";
import type { CalendarBaseViews } from "../src/views";

import { renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024
const dateUtils = new DateFnsAdapter();

interface Item {
  id: number;
  start: Date;
  end: Date;
}

const at = (day: number, hour: number): Item => ({
  id: day * 100 + hour,
  start: new Date(2024, 4, day, hour),
  end: new Date(2024, 4, day, hour + 1),
});
// one event on the 14th, three on the 15th
const items = [at(14, 9), at(15, 9), at(15, 11), at(15, 14)];

const day = (date: Date) => screen.getByRole("button", { name: dateUtils.format(date, "dateLong") });

function renderYear(views: CalendarBaseViews<Item>, props: { onChangeView?: (view: string) => void } = {}) {
  return renderWithLocalization(
    <CalendarBase<Item>
      defaultView="year"
      defaultViewValue={FIXED_DATE}
      items={items}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      renderEvent={() => null}
      views={views}
      {...props}
    />
  );
}

describe("YearView", () => {
  it("shows the twelve months of the year, a dot on each day with events", () => {
    const { container } = renderYear({ week: weekView(), year: yearView() });

    expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-selected", "true");
    expect(container.querySelectorAll("section")).toHaveLength(12);
    expect(screen.getByRole("region", { name: "January" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "December" })).toBeInTheDocument();
    // the days of each month only: 366 in 2024
    expect(container.querySelectorAll("[data-ww-day]")).toHaveLength(366);

    const dots = container.querySelectorAll('[class*="root__dot"]');
    expect(dots).toHaveLength(2);
    expect(day(new Date(2024, 4, 14)).querySelector('[class*="isStrong"]')).toBeNull();
    expect(day(new Date(2024, 4, 15)).querySelector('[class*="isStrong"]')).not.toBeNull();
  });

  it("opens a clicked day in the day view, else the week view", () => {
    const onChangeView = vi.fn();
    renderYear({ week: weekView(), month: monthView(), year: yearView() }, { onChangeView });

    act(() => day(new Date(2024, 4, 15)).click());

    expect(onChangeView).toHaveBeenLastCalledWith("week");
    expect(screen.getByRole("button", { name: "Week" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(/13\s*–\s*19 May 2024/)).toBeInTheDocument();
  });

  it("opens a month's name in the month view", () => {
    renderYear({ day: dayView(), month: monthView(), year: yearView() });

    act(() => screen.getByRole("button", { name: "March" }).click());

    expect(screen.getByRole("button", { name: "Month" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("March 2024")).toBeInTheDocument();
  });

  it("draws the user's mark and reports a click with onDayClick", () => {
    const onDayClick = vi.fn();
    renderYear({
      week: weekView(),
      year: yearView<Item>({ renderDay: (_, dayItems) => (dayItems.length ? `${dayItems.length}` : null), onDayClick }),
    });

    expect(day(new Date(2024, 4, 15))).toHaveTextContent("153");
    act(() => day(new Date(2024, 4, 15)).click());

    expect(onDayClick).toHaveBeenCalledWith(new Date(2024, 4, 15));
    // the calendar stays on the year
    expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps one day in the tab order and moves between days with the arrow keys", () => {
    const { container } = renderYear({ week: weekView(), year: yearView() });

    const tabbable = container.querySelectorAll('[data-ww-day][tabindex="0"]');
    expect(tabbable).toHaveLength(1);
    // today is not in 2024: 1 January
    expect(tabbable[0]).toBe(day(new Date(2024, 0, 1)));

    const may15 = day(new Date(2024, 4, 15));
    act(() => may15.focus());
    fireEvent.keyDown(may15, { key: "ArrowDown" });
    expect(day(new Date(2024, 4, 22))).toHaveFocus();
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowLeft" });
    expect(day(new Date(2024, 4, 21))).toHaveFocus();
    expect(container.querySelectorAll('[data-ww-day][tabindex="0"]')).toHaveLength(1);
  });

  it("is among the views of Calendar, with its options", () => {
    const onDayClick = vi.fn();
    renderWithLocalization(
      <Calendar
        defaultView="year"
        defaultViewValue={FIXED_DATE}
        renderEvent={() => null}
        views={{ year: { onDayClick } }}
      />
    );
    expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(day(new Date(2024, 4, 15)));
    expect(onDayClick).toHaveBeenCalledWith(new Date(2024, 4, 15));
  });
});

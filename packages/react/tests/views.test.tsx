import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import CalendarBase from "../src/CalendarBase";
import { dayView, monthView, weekView } from "../src/views";
import type { CalendarBaseViews } from "../src/views";

import { LocalizationWrapper, renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

const tab = (name: string) => screen.queryByRole("button", { name });

describe("Calendar views", () => {
  it("offers every view, with or without options", () => {
    const { rerender } = render(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} />, {
      wrapper: LocalizationWrapper,
    });
    expect(tab("Day")).toBeInTheDocument();
    expect(tab("Week")).toBeInTheDocument();
    expect(tab("Month")).toBeInTheDocument();

    rerender(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} views={{ week: { timeStep: 30 } }} />);
    expect(tab("Day")).toBeInTheDocument();
    expect(tab("Month")).toBeInTheDocument();
  });
});

describe("ref", () => {
  it("reaches the root element of Calendar and CalendarBase, in React 18 too", () => {
    const calendarRef = createRef<HTMLDivElement>();
    const baseRef = createRef<HTMLDivElement>();
    renderWithLocalization(
      <>
        <Calendar ref={calendarRef} defaultViewValue={FIXED_DATE} renderEvent={() => null} />
        <CalendarBase
          ref={baseRef}
          defaultViewValue={FIXED_DATE}
          renderEvent={() => null}
          views={{ week: weekView() }}
        />
      </>
    );
    expect(calendarRef.current).toBeInstanceOf(HTMLDivElement);
    expect(calendarRef.current?.className).toMatch(/root/);
    expect(baseRef.current).toBeInstanceOf(HTMLDivElement);
    expect(baseRef.current).not.toBe(calendarRef.current);
  });
});

describe("CalendarBase", () => {
  it("offers only the views given", () => {
    const { container } = renderWithLocalization(
      <CalendarBase
        defaultViewValue={FIXED_DATE}
        renderEvent={() => null}
        views={{ week: weekView(), month: monthView() }}
      />
    );

    const tabs = [...container.querySelectorAll('[class*="viewTab"]')].map((element) => element.textContent);
    expect(tabs).toEqual(["Week", "Month"]);
    expect(tab("Week")).toHaveAttribute("aria-selected", "true");
  });

  it("shows the first view when week is not offered", () => {
    const { container } = renderWithLocalization(
      <CalendarBase
        defaultViewValue={FIXED_DATE}
        renderEvent={() => null}
        views={{ day: dayView(), month: monthView() }}
      />
    );

    expect(tab("Day")).toHaveAttribute("aria-selected", "true");
    // one day column, not the 42 cells of the month grid
    expect(container.querySelectorAll("[data-day-index]")).toHaveLength(1);
  });

  it("leaves a view no longer offered", () => {
    const ui = (views: CalendarBaseViews<unknown>) => (
      <CalendarBase defaultViewValue={FIXED_DATE} renderEvent={() => null} views={views} />
    );
    const { rerender } = render(ui({ week: weekView(), month: monthView() }), { wrapper: LocalizationWrapper });
    act(() => tab("Month")?.click());
    expect(tab("Month")).toHaveAttribute("aria-selected", "true");

    rerender(ui({ day: dayView(), week: weekView() }));
    expect(tab("Month")).not.toBeInTheDocument();
    expect(tab("Week")).toHaveAttribute("aria-selected", "true");
  });

  it("draws the month view with its options", () => {
    const onDayClick = vi.fn();
    const { container } = renderWithLocalization(
      <CalendarBase
        defaultViewValue={FIXED_DATE}
        renderEvent={() => null}
        views={{ month: monthView({ renderDay: () => "x", onDayClick }) }}
      />
    );

    // a single view: no switch, and the month grid with the day content
    expect(tab("Month")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Choose view/ })).not.toBeInTheDocument();
    const day = container.querySelector<HTMLElement>('[data-day-index="16"]');
    expect(day).toHaveTextContent("x");
    act(() => day?.click());
    expect(onDayClick).toHaveBeenCalledTimes(1);
  });

  it("gives the month view the event type of the calendar", () => {
    type Item = { id: number; title: string; start: Date; end: Date };
    const items: Item[] = [
      { id: 1, title: "Standup", start: new Date(2024, 4, 15, 9), end: new Date(2024, 4, 15, 10) },
    ];
    const { container } = renderWithLocalization(
      <CalendarBase<Item>
        defaultView="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => item}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => item.title}
        views={{
          week: weekView(),
          month: monthView({
            renderDay: (_date, dayItems) => {
              expectTypeOf(dayItems).toEqualTypeOf<Item[]>();
              return dayItems.map((item) => item.title).join();
            },
          }),
        }}
      />
    );

    expect(container.querySelector('[data-day-index="16"]')).toHaveTextContent("Standup");
  });

  it("keeps the timeline mounted between day and week", () => {
    const { container } = renderWithLocalization(
      <CalendarBase
        defaultViewValue={FIXED_DATE}
        renderEvent={() => null}
        views={{ day: dayView(), week: weekView() }}
      />
    );
    const viewport = container.querySelector("[data-day-index]")?.parentElement?.closest("div");
    act(() => tab("Day")?.click());
    expect(container.querySelectorAll("[data-day-index]")).toHaveLength(1);
    expect(viewport?.isConnected).toBe(true);
  });

  it("needs at least one view", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      renderWithLocalization(<CalendarBase defaultViewValue={FIXED_DATE} renderEvent={() => null} views={{}} />)
    ).toThrow("at least one view");
    error.mockRestore();
  });
});
